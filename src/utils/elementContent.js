/** Return the insertion position of a node's inner text among its children. */
export function innerTextPosition(node) {
  return Math.min(node.textPosition ?? 0, node.children?.length ?? 0);
}

/** Check whether a node has static or bound inner text to move past. */
export function hasInnerText(node) {
  return Boolean(node.text || node.bind?.trim());
}

/** Insert rendered inner text at its saved position without modifying children. */
export function withInnerText(node, children, text) {
  if (text === undefined) return children;
  const position = innerTextPosition(node);
  return [...children.slice(0, position), text, ...children.slice(position)];
}
