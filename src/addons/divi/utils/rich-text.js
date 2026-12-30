/** Find supported rich-text JSX children without treating attributes as HTML. */
export function richTextChildren(ast, richTextKeys, componentName) {
  const keys = new Set(richTextKeys);
  if (!keys.size) return new Map();
  const names = new Set();
  const richBindings = new Set();
  const declarations = new Map();
  let entry;
  for (const statement of ast.program.body) {
    const declaration = statement.declaration || statement;
    if (declaration.type === 'FunctionDeclaration') declarations.set(declaration.id.name, declaration);
    if (declaration.type === 'VariableDeclaration') {
      for (const item of declaration.declarations) {
        if (item.id.type === 'Identifier') declarations.set(item.id.name, item.init);
      }
    }
    if (statement.type === 'ExportDefaultDeclaration') entry = declaration;
  }
  if (entry?.type === 'Identifier') entry = declarations.get(entry.name);
  if (!entry) entry = declarations.get(componentName);
  if (!entry || !['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(entry.type)) {
    throw new Error(`${componentName}: cannot identify the component for rich-text rendering.`);
  }
  /** Track direct property bindings from a destructured props object. */
  const bindPattern = (pattern) => {
    if (pattern.type === 'Identifier') {
      names.add(pattern.name);
    } else if (pattern.type === 'ObjectPattern') {
      for (const property of pattern.properties) {
        if (property.type !== 'ObjectProperty' || property.computed) {
          throw new Error(`${componentName}: unsupported rich-text props destructuring.`);
        }
        if (!keys.has(property.key.name ?? property.key.value)) continue;
        const target = property.value.type === 'AssignmentPattern' ? property.value.left : property.value;
        if (target.type !== 'Identifier') throw new Error(`${componentName}: unsupported rich-text binding.`);
        richBindings.add(target.name);
      }
    } else {
      throw new Error(`${componentName}: unsupported rich-text props parameter.`);
    }
  };
  if (entry.params[0]) bindPattern(entry.params[0]);
  /** Determine whether a node accesses a configured rich-text property. */
  const isRichProp = (node) => node?.type === 'Identifier' && richBindings.has(node.name) ||
    (node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression') &&
      node.object.type === 'Identifier' && names.has(node.object.name) &&
      keys.has(node.computed ? node.property.value : node.property.name);
  /** Recognize a single rich-text value with an optional string fallback. */
  const isRichValue = (node) => {
    if (isRichProp(node)) return true;
    if (node?.type === 'LogicalExpression' && ['??', '||'].includes(node.operator) &&
        node.right.type === 'StringLiteral') return isRichValue(node.left);
    if (node?.type === 'CallExpression' && node.callee.type === 'Identifier' &&
        node.callee.name === 'String' && node.arguments.length === 1) return isRichValue(node.arguments[0]);
    return node?.type === 'TemplateLiteral' && node.expressions.length === 1 &&
      node.quasis.every((part) => part.value.cooked === '') && isRichValue(node.expressions[0]);
  };
  /** Search an expression for a rich-text property reference. */
  const containsRichProp = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (isRichProp(node)) return true;
    if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
      return containsRichProp(node.object) || node.computed && containsRichProp(node.property);
    }
    return Object.values(node).some((value) => Array.isArray(value)
      ? value.some(containsRichProp) : value?.type && containsRichProp(value));
  };
  /** Detect property accesses whose key cannot be matched to metadata. */
  const containsDynamicProp = (node) => {
    if (!node || typeof node !== 'object') return false;
    if ((node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') &&
        node.object.type === 'Identifier' && names.has(node.object.name) && node.computed &&
        node.property.type !== 'StringLiteral' && node.property.type !== 'NumericLiteral') return true;
    return Object.values(node).some((value) => Array.isArray(value)
      ? value.some(containsDynamicProp) : value?.type && containsDynamicProp(value));
  };
  if (entry.body.type === 'BlockStatement') {
    for (const statement of entry.body.body) {
      if (statement.type !== 'VariableDeclaration') continue;
      for (const binding of statement.declarations) {
        const init = binding.init;
        const spreadIndex = init?.type === 'ObjectExpression' ? init.properties.findLastIndex((property) =>
          property.type === 'SpreadElement' && property.argument.type === 'Identifier' && names.has(property.argument.name)) : -1;
        const propsObject = init?.type === 'Identifier' && names.has(init.name) || spreadIndex !== -1;
        if (spreadIndex !== -1 && init.properties.slice(spreadIndex + 1).some((property) =>
          property.type !== 'ObjectProperty' || property.computed || keys.has(property.key.name ?? property.key.value))) {
          throw new Error(`${componentName}: rich-text props may be overwritten at line ${binding.loc?.start.line ?? '?'}.`);
        }
        if (propsObject) bindPattern(binding.id);
        else if (binding.id.type === 'Identifier' && isRichValue(init)) richBindings.add(binding.id.name);
        else if (containsRichProp(init) || containsDynamicProp(init)) {
          throw new Error(`${componentName}: unsupported derived rich-text binding at line ${binding.loc?.start.line ?? '?'}.`);
        }
        /** Reject reassignment that would invalidate the tracked property bindings. */
        const checkAssignments = (node) => {
          if (!node || typeof node !== 'object') return;
          const target = node.type === 'AssignmentExpression' ? node.left :
            node.type === 'UpdateExpression' ? node.argument : null;
          if (target?.type === 'Identifier' && (names.has(target.name) || richBindings.has(target.name)) ||
              (target?.type === 'MemberExpression' || target?.type === 'OptionalMemberExpression') &&
                target.object.type === 'Identifier' && names.has(target.object.name) &&
                (target.computed && target.property.type !== 'StringLiteral' || keys.has(target.computed ? target.property.value : target.property.name))) {
            throw new Error(`${componentName}: reassigned rich-text binding at line ${node.loc?.start.line ?? '?'}.`);
          }
          for (const value of Object.values(node)) {
            if (Array.isArray(value)) value.forEach(checkAssignments);
            else if (value?.type) checkAssignments(value);
          }
        };
        checkAssignments(entry.body);
      }
    }
  }
  const children = new Map();
  /** Traverse JSX children while leaving attribute and condition expressions alone. */
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      node.children.forEach(visit);
      return;
    }
    if (node.type === 'JSXExpressionContainer') {
      const expression = node.expression;
      if (isRichValue(expression)) {
        children.set(expression.start, expression);
        return;
      }
      if (expression.type === 'ConditionalExpression') {
        visit({ type: 'JSXExpressionContainer', expression: expression.consequent });
        visit({ type: 'JSXExpressionContainer', expression: expression.alternate });
        return;
      }
      if (expression.type === 'LogicalExpression' && expression.operator === '&&') {
        visit({ type: 'JSXExpressionContainer', expression: expression.right });
        return;
      }
      if (expression.type === 'JSXElement' || expression.type === 'JSXFragment') {
        visit(expression);
        return;
      }
      if (containsRichProp(expression) || containsDynamicProp(expression)) {
        throw new Error(`${componentName}: unsupported rich-text child expression at line ${expression.loc?.start.line ?? '?'}.`);
      }
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value?.type) visit(value);
    }
  };
  visit(entry.body);
  return children;
}
