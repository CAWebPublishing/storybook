import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

/** Unwrap TypeScript and parenthesized metadata expressions. */
function unwrap(expression) {
  let node = expression;
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node))) {
    node = node.expression;
  }
  return node;
}

/**
 * Prepare safe title edits for stories in a component directory.
 * @param {string} componentDir Component directory.
 * @param {boolean} active Whether the component is active.
 * @returns {{path: string, original: string, content: string, oldTitle: string, newTitle: string}[]} Story edits.
 */
export function prepareStoryDeprecation(componentDir, active) {
  const entries = fs.readdirSync(componentDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.stories\.[cm]?[jt]sx?$/i.test(entry.name));
  if (!entries.length) throw new Error(`No story files found in ${componentDir}.`);
  return entries.flatMap((entry) => {
    const file = path.join(componentDir, entry.name);
    const original = fs.readFileSync(file, 'utf8');
    const kind = /jsx$/i.test(entry.name) ? ts.ScriptKind.JSX
      : /tsx$/i.test(entry.name) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true, kind);
    const unsupported = () => {
      throw new Error(`Cannot safely update the story title in ${file}; use a static default-export title.`);
    };
    if (source.parseDiagnostics.length) return unsupported();
    const declaration = source.statements.find((statement) =>
      ts.isExportAssignment(statement) && !statement.isExportEquals);
    let metadata = unwrap(declaration?.expression);
    if (metadata && ts.isIdentifier(metadata)) {
      const declarations = source.statements.filter(ts.isVariableStatement)
        .flatMap((statement) => [...statement.declarationList.declarations])
        .filter((item) => ts.isIdentifier(item.name) && item.name.text === metadata.text);
      metadata = declarations.length === 1 ? unwrap(declarations[0].initializer) : undefined;
    }
    if (!metadata || !ts.isObjectLiteralExpression(metadata)) return unsupported();
    if (metadata.properties.some(ts.isSpreadAssignment)) return unsupported();
    const properties = metadata.properties.filter((property) => ts.isPropertyAssignment(property) &&
      ((ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) && property.name.text === 'title'));
    if (properties.length !== 1) return unsupported();
    const title = unwrap(properties[0].initializer);
    if (!title || !(ts.isStringLiteral(title) || ts.isNoSubstitutionTemplateLiteral(title))) return unsupported();
    const parts = title.text.split('/');
    if (parts.some((part) => !part.trim())) return unsupported();
    const index = parts.length - 1;
    if (active && index > 0 && parts[index - 1] === 'Deprecated') parts.splice(index - 1, 1);
    if (!active && (index === 0 || parts[index - 1] !== 'Deprecated')) parts.splice(index, 0, 'Deprecated');
    const next = parts.join('/');
    if (next === title.text) return [];
    const start = title.getStart(source);
    const quote = original[start];
    let escaped = next.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`)
      .replaceAll('\n', '\\n').replaceAll('\r', '\\r');
    if (quote === '`') escaped = escaped.replaceAll('${', '\\${');
    return [{
      path: file, original, content: original.slice(0, start) + quote + escaped + quote + original.slice(title.end),
      oldTitle: title.text, newTitle: next,
    }];
  });
}
