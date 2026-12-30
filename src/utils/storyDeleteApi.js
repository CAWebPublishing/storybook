import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { loadCsf } from 'storybook/internal/csf-tools';
import { applyFileChanges } from './attributesApi.js';

/** Create an error with an HTTP status for a rejected deletion. */
function error(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

/** Check whether a real file remains inside a configured story root. */
function inside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
}

/** Locate a declaration separator while leaving surrounding comments intact. */
function commaBetween(source, start, end) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source.slice(start, end));
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    if (scanner.getToken() === ts.SyntaxKind.CommaToken) return start + scanner.getTokenPos();
  }
  throw error(409, 'Unable to safely edit the story export.');
}

/** Apply non-overlapping edits from right to left without reformatting the file. */
function editSource(source, edits) {
  return edits.sort((a, b) => b.start - a.start).reduce((text, edit) =>
    text.slice(0, edit.start) + (edit.text || '') + text.slice(edit.end), source);
}

/** Remove the selected story export without changing unrelated code or references. */
export function removeStoryExport(source, file, storyId) {
  const csf = loadCsf(source, { fileName: file, makeTitle: (title) => title || 'Story' }).parse();
  const suffix = storyId.split('--').at(-1);
  const matches = csf.stories.filter((story) => story.id.endsWith(`--${suffix}`));
  if (!suffix || matches.length !== 1) throw error(404, 'The selected story was not found in its source file.');
  const name = matches[0].exportName;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
    /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : /\.ts$/i.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JSX);
  if (tree.parseDiagnostics.length) throw error(400, 'The story file contains syntax errors.');

  for (const statement of tree.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      const entries = statement.exportClause.elements;
      const index = entries.findIndex((entry) => entry.name.text === name);
      if (index < 0) continue;
      if (entries.length === 1) return source.slice(0, statement.getStart(tree)) + source.slice(statement.end);
      const target = entries[index];
      const comma = index < entries.length - 1
        ? commaBetween(source, target.end, entries[index + 1].getStart(tree))
        : commaBetween(source, entries[index - 1].end, target.getStart(tree));
      return editSource(source, [{ start: target.getStart(tree), end: target.end }, { start: comma, end: comma + 1 }]);
    }
    const modifier = statement.modifiers?.find((item) => item.kind === ts.SyntaxKind.ExportKeyword);
    if (!modifier) continue;
    const declaration = ts.isVariableStatement(statement)
      ? statement.declarationList.declarations.find((item) => ts.isIdentifier(item.name) && item.name.text === name)
      : (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name?.text === name ? statement : null;
    if (!declaration) continue;
    if (ts.isVariableStatement(statement) && statement.declarationList.declarations.length !== 1) {
      if (statement.modifiers.length !== 1) throw error(409, 'This story export cannot be safely deleted automatically.');
      const declarations = statement.declarationList.declarations;
      const index = declarations.indexOf(declaration);
      const flags = statement.declarationList.flags;
      const kind = flags & ts.NodeFlags.Const ? 'const' : flags & ts.NodeFlags.Let ? 'let' : 'var';
      const edits = [];
      if (index === 0) edits.push({ start: modifier.getStart(tree), end: modifier.end });
      else {
        const comma = commaBetween(source, declarations[index - 1].end, declaration.getStart(tree));
        edits.push({ start: comma, end: comma + 1, text: `; ${kind}` });
      }
      if (index < declarations.length - 1) {
        const comma = commaBetween(source, declaration.end, declarations[index + 1].getStart(tree));
        edits.push({ start: comma, end: comma + 1, text: `; export ${kind}` });
      }
      return editSource(source, edits);
    }
    let referenced = false;
    /** Retain a local declaration when other code in the file uses it. */
    const visit = (node) => {
      if (node === statement) return;
      if (ts.isIdentifier(node) && node.text === name) referenced = true;
      ts.forEachChild(node, visit);
    };
    tree.statements.forEach(visit);
    return referenced
      ? source.slice(0, modifier.getStart(tree)) + source.slice(modifier.end).replace(/^[ \t]+/, '')
      : source.slice(0, statement.getStart(tree)) + source.slice(statement.end);
  }
  throw error(409, 'This story export cannot be safely deleted automatically.');
}

/** Register the development-only story deletion endpoint. */
export function registerStoryDeleteMiddleware(app, { rootDir, storyRoots }) {
  app.delete('/__caweb/story', async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    try {
      let origin;
      try { origin = new URL(request.headers.origin); } catch { throw error(403, 'A same-origin request is required.'); }
      if (!['http:', 'https:'].includes(origin.protocol) || origin.host !== request.headers.host) {
        throw error(403, 'A same-origin request is required.');
      }
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > 16384) throw error(413, 'The request is too large.');
      }
      let input;
      try { input = JSON.parse(body); } catch { throw error(400, 'Invalid JSON request.'); }
      if (!input || typeof input.importPath !== 'string' || typeof input.storyId !== 'string' ||
          !input.storyId.includes('--') || !/\.stories\.[cm]?[jt]sx?$/i.test(input.importPath)) {
        throw error(400, 'A story ID and source path are required.');
      }
      const file = path.resolve(rootDir, input.importPath);
      let stat;
      try { stat = fs.lstatSync(file); } catch (cause) {
        if (cause.code === 'ENOENT') throw error(404, 'The story source no longer exists.');
        throw cause;
      }
      if (!stat.isFile()) throw error(403, 'The story source must be a regular file.');
      const realFile = fs.realpathSync(file);
      const projectRoot = fs.realpathSync(rootDir);
      if (!storyRoots.some((root) => {
        if (!fs.existsSync(root)) return false;
        const realRoot = fs.realpathSync(root);
        return (realRoot === projectRoot || inside(projectRoot, realRoot)) && inside(realRoot, realFile);
      })) {
        throw error(403, 'The story source is outside the configured story roots.');
      }
      const original = fs.readFileSync(realFile, 'utf8');
      const content = removeStoryExport(original, realFile, input.storyId);
      applyFileChanges([{ path: realFile, original, content }]);
      response.end(JSON.stringify({ ok: true }));
    } catch (cause) {
      response.statusCode = cause.statusCode || 500;
      response.end(JSON.stringify({ error: cause.message }));
    }
  });
}
