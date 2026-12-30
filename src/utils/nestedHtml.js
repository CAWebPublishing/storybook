import Handlebars from 'handlebars';

/** Rewrite child template paths into the parent instance's Controls namespace. */
export function mapNestedTemplate(source, mapKey, resourcePath) {
  const tree = Handlebars.parse(source);
  const lineOffsets = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '\n') lineOffsets.push(index + 1);
  }
  const edits = [];
  /** Visit template expressions without rewriting helper names. */
  const visit = (node, context = '') => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'PathExpression') {
      if (node.data || node.depth || !node.parts.length) {
        throw new Error(`Unsupported nested HTML template path "${node.original}" in ${resourcePath}`);
      }
      const mapped = mapKey(node.parts[0]);
      if (mapped && typeof mapped === 'object' && Object.hasOwn(mapped, 'projectValue')) {
        let value = mapped.projectValue;
        for (const part of node.parts.slice(1)) {
          value = value != null && Object.hasOwn(Object(value), part) ? value[part] : undefined;
        }
        let literal;
        if (context === 'condition' && value !== null && typeof value === 'object') {
          literal = String(!Handlebars.Utils.isEmpty(value));
        } else if (value === undefined) literal = 'undefined';
        else if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) literal = JSON.stringify(value);
        else throw new Error(`Unsupported nested HTML helper argument "${node.original}" in ${resourcePath}`);
        const start = lineOffsets[node.loc.start.line - 1] + node.loc.start.column;
        const end = lineOffsets[node.loc.end.line - 1] + node.loc.end.column;
        edits.push({ start, end, value: literal });
        return;
      }
      const parts = [mapped, ...node.parts.slice(1)];
      if (parts.some((part) => String(part).includes(']'))) {
        throw new Error(`Unsupported nested HTML template key in ${resourcePath}`);
      }
      const start = lineOffsets[node.loc.start.line - 1] + node.loc.start.column;
      const end = lineOffsets[node.loc.end.line - 1] + node.loc.end.column;
      edits.push({ start, end, value: parts.map((part) => `[${part}]`).join('.') });
      return;
    }
    if (node.type === 'BlockStatement') {
      if (!['if', 'unless'].includes(node.path.original)) {
        throw new Error(`Unsupported nested HTML block "${node.path.original}" in ${resourcePath}`);
      }
      node.params.forEach((param) => visit(param, 'condition'));
      visit(node.hash);
      visit(node.program);
      visit(node.inverse);
      return;
    }
    if (node.type === 'MustacheStatement' || node.type === 'SubExpression') {
      if (node.params.length || node.hash?.pairs?.length) {
        node.params.forEach(visit);
        visit(node.hash);
      } else if (node.type === 'MustacheStatement' && node.path.type === 'PathExpression' &&
          !node.path.data && !node.path.depth && node.path.parts.length) {
        const mapped = mapKey(node.path.parts[0]);
        if (mapped && typeof mapped === 'object' && Object.hasOwn(mapped, 'projectValue')) {
          let value = mapped.projectValue;
          for (const part of node.path.parts.slice(1)) {
            value = value != null && Object.hasOwn(Object(value), part) ? value[part] : undefined;
          }
          const rendered = node.escaped ? Handlebars.escapeExpression(value) : String(value ?? '');
          const start = lineOffsets[node.loc.start.line - 1] + node.loc.start.column;
          const end = lineOffsets[node.loc.end.line - 1] + node.loc.end.column;
          edits.push({ start, end, value: rendered.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;') });
        } else visit(node.path);
      } else visit(node.path);
      return;
    }
    if (node.type === 'PartialStatement' || node.type === 'PartialBlockStatement') {
      throw new Error(`Unsupported nested HTML partial in ${resourcePath}`);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc') continue;
      if (Array.isArray(value)) value.forEach(visit);
      else if (value?.type) visit(value);
    }
  };
  visit(tree);
  return edits.sort((a, b) => b.start - a.start)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.value + text.slice(edit.end), source);
}
