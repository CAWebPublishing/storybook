import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import { richTextChildren } from './rich-text.js';
import { resolveComponentImport } from '../../../utils/componentImports.js';

/** Encode a value as a PHP single-quoted string. */
const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Compile supported JSX component expressions into PHP rendering code. */
export function compileJsxToPhp(source, {
  componentDir, componentName, richTextKeys = [], componentRoots = [componentDir],
  sourceFile, activeFiles = new Set(),
}) {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const richChildren = richTextChildren(ast, richTextKeys, componentName);
  const bindings = new Map([['undefined', 'null']]);
  const declarations = new Map();
  const componentImports = new Map();
  const active = new Set(activeFiles);
  if (sourceFile) {
    const realFile = fs.realpathSync(sourceFile);
    if (active.has(realFile)) throw new Error(`Circular component import: ${realFile}`);
    active.add(realFile);
  }
  let entry;
  /** Report unsupported component syntax with its source location. */
  const unsupported = (node, message = node?.type) => {
    throw new Error(`${componentName}: unsupported JSX/PHP conversion (${message}) at line ${node?.loc?.start.line ?? '?'}.`);
  };
  for (const statement of ast.program.body) {
    const node = statement.declaration || statement;
    if (node.type === 'FunctionDeclaration') declarations.set(node.id.name, node);
    if (node.type === 'VariableDeclaration') {
      for (const declaration of node.declarations) {
        if (declaration.id.type === 'Identifier') declarations.set(declaration.id.name, declaration.init);
      }
    }
    if (statement.type === 'ExportDefaultDeclaration') entry = node;
    if (statement.type === 'ImportDeclaration' && statement.source.value.endsWith('.json')) {
      const file = path.resolve(componentDir, statement.source.value);
      const value = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const specifier of statement.specifiers) {
        if (specifier.type !== 'ImportDefaultSpecifier') unsupported(specifier, 'named JSON import');
        bindings.set(specifier.local.name, `json_decode(${quote(JSON.stringify(value))}, true)`);
      }
    }
    if (statement.type === 'ImportDeclaration' && statement.source.value.startsWith('.') &&
        !/\.(?:json|s?css)$/.test(statement.source.value)) {
      for (const specifier of statement.specifiers) {
        componentImports.set(specifier.local.name, { specifier, request: statement.source.value });
      }
    }
  }
  if (entry?.type === 'Identifier') entry = declarations.get(entry.name);
  if (!entry) entry = declarations.get(componentName);
  if (!entry || !['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(entry.type)) {
    throw new Error(`${componentName}: a function component export is required for PHP rendering.`);
  }

  /** Compile a property access key to PHP. */
  const keyOf = (node) => node.computed ? expression(node.property) : quote(node.property.name);
  /** Read a property key when it is a literal. */
  const literalKey = (node) => node.computed ? node.property.value : node.property.name;
  /** Join generated PHP string expressions. */
  const concat = (parts) => parts.length ? `(${parts.join(' . ')})` : "''";
  /** Convert a JavaScript binding name to a PHP variable name. */
  const variable = (name) => `$jsx_${name.replace(/[^a-zA-Z0-9_]/g, '_')}`;
  /** Convert a supported JavaScript regular expression to a PHP pattern. */
  const regex = (node) => {
    if (/[^gimsuy]/.test(node.flags)) unsupported(node, 'regular expression flags');
    return quote(`~${node.pattern.replace(/~/g, '\\~')}~${node.flags.replace(/[gy]/g, '')}`);
  };
  /** Compile supported JavaScript calls and methods to PHP. */
  const call = (node) => {
    const filtered = node.arguments[0];
    const entries = filtered?.callee?.object;
    const callback = filtered?.arguments?.[0];
    const parameter = callback?.params?.[0];
    if (node.callee.type === 'MemberExpression' && !node.callee.computed &&
        node.callee.object.name === 'Object' && node.callee.property.name === 'fromEntries' &&
        node.arguments.length === 1 && filtered?.type === 'CallExpression' &&
        filtered.callee.type === 'MemberExpression' && !filtered.callee.computed &&
        filtered.callee.property.name === 'filter' && filtered.arguments.length === 1 &&
        entries?.type === 'CallExpression' && entries.callee.type === 'MemberExpression' &&
        !entries.callee.computed && entries.callee.object.name === 'Object' &&
        entries.callee.property.name === 'entries' && entries.arguments.length === 1 &&
        callback?.type === 'ArrowFunctionExpression' && !callback.async &&
        callback.params.length === 1 && parameter?.type === 'ArrayPattern' &&
        parameter.elements.length === 2 && !parameter.elements[0] &&
        parameter.elements[1]?.type === 'Identifier' && callback.body.type !== 'BlockStatement') {
      // The generated style filter uses only its value argument; reject captured bindings.
      const saved = new Map(bindings);
      let predicate;
      try {
        bindings.clear();
        bindings.set(parameter.elements[1].name, '$jsx_filter_value');
        predicate = expression(callback.body);
      } finally {
        bindings.clear();
        saved.forEach((value, key) => bindings.set(key, value));
      }
      return `array_filter((${expression(entries.arguments[0])} ?? []), static function ($jsx_filter_value) { return self::jsx_truthy(${predicate}); })`;
    }
    const args = node.arguments.map((argument) => {
      if (argument.type === 'SpreadElement') unsupported(argument);
      return expression(argument);
    });
    if (node.callee.type === 'Identifier') {
      if (node.callee.name === 'String') return `self::jsx_string(${args[0] ?? "''"})`;
      if (node.callee.name === 'Boolean') return `self::jsx_truthy(${args[0] ?? 'false'})`;
      unsupported(node, `call to ${node.callee.name}`);
    }
    const callee = node.callee;
    if (!['MemberExpression', 'OptionalMemberExpression'].includes(callee.type) || callee.computed) unsupported(node);
    const method = callee.property.name;
    if (callee.object.type === 'Identifier' && callee.object.name === 'React' && method === 'createElement') {
      return `self::jsx_element(${args[0]}, ${args[1] ?? '[]'}, ${node.arguments.slice(2).map(child).join(' . ') || "''"})`;
    }
    if (callee.object.type === 'Identifier' && callee.object.name === 'Array' && method === 'isArray') {
      return `is_array(${args[0]})`;
    }
    if (method === 'test' && callee.object.type === 'RegExpLiteral') {
      return `(preg_match(${regex(callee.object)}, self::jsx_string(${args[0]})) === 1)`;
    }
    const object = expression(callee.object);
    if (method === 'filter' && node.arguments[0]?.type === 'Identifier' && node.arguments[0].name === 'Boolean') {
      return `array_values(array_filter(${object}, [self::class, 'jsx_truthy']))`;
    }
    if (method === 'join') return `implode(${args[0] ?? "','"}, array_map([self::class, 'jsx_string'], ${object}))`;
    if (method === 'trim') return `trim(self::jsx_string(${object}))`;
    if (method === 'toLowerCase') return `strtolower(self::jsx_string(${object}))`;
    if (method === 'toUpperCase') return `strtoupper(self::jsx_string(${object}))`;
    if (method === 'includes') return `self::jsx_includes(${object}, ${args[0]})`;
    if (method === 'replaceAll') {
      if (node.arguments[0]?.type === 'RegExpLiteral') {
        if (!node.arguments[0].flags.includes('g')) unsupported(node, 'replaceAll requires a global regular expression');
        return `preg_replace(${regex(node.arguments[0])}, ${args[1]}, self::jsx_string(${object}))`;
      }
      return `str_replace(${args[0]}, ${args[1]}, self::jsx_string(${object}))`;
    }
    if (method === 'replace') {
      const pattern = node.arguments[0]?.type === 'RegExpLiteral'
        ? regex(node.arguments[0]) : `('~' . preg_quote(${args[0]}, '~') . '~')`;
      const count = node.arguments[0]?.flags?.includes('g') ? '-1' : '1';
      return `preg_replace(${pattern}, ${args[1]}, self::jsx_string(${object}), ${count})`;
    }
    unsupported(node, `method ${method}`);
  };
  /** Compile a supported JavaScript expression to its PHP equivalent. */
  const expression = (node) => {
    if (!node) return 'null';
    switch (node.type) {
      case 'StringLiteral': return quote(node.value);
      case 'NumericLiteral': return String(node.value);
      case 'BooleanLiteral': return String(node.value);
      case 'NullLiteral': return 'null';
      case 'RegExpLiteral': return regex(node);
      case 'Identifier':
        if (node.name === 'Boolean') return "'Boolean'";
        if (bindings.has(node.name)) return bindings.get(node.name);
        unsupported(node, `identifier ${node.name}`);
        break;
      case 'MemberExpression':
      case 'OptionalMemberExpression':
        if (literalKey(node) === 'length') return `self::jsx_length(${expression(node.object)})`;
        return `((${expression(node.object)})[${keyOf(node)}] ?? null)`;
      case 'ObjectExpression': {
        const parts = node.properties.map((property) => {
          if (property.type === 'SpreadElement') return `(${expression(property.argument)} ?? [])`;
          if (property.type !== 'ObjectProperty' || property.method) unsupported(property);
          const key = property.computed ? expression(property.key) : quote(property.key.name ?? property.key.value);
          return `[${key} => ${expression(property.value)}]`;
        });
        return parts.length ? `array_merge(${parts.join(', ')})` : '[]';
      }
      case 'ArrayExpression':
        return `[${node.elements.map((item) => item?.type === 'SpreadElement'
          ? `...${expression(item.argument)}` : expression(item)).join(', ')}]`;
      case 'TemplateLiteral':
        return concat(node.quasis.flatMap((part, index) => [
          quote(part.value.cooked),
          ...(node.expressions[index] ? [`self::jsx_string(${expression(node.expressions[index])})`] : []),
        ]));
      case 'ConditionalExpression':
        return `(self::jsx_truthy(${expression(node.test)}) ? ${expression(node.consequent)} : ${expression(node.alternate)})`;
      case 'LogicalExpression': {
        const left = expression(node.left);
        const right = expression(node.right);
        if (node.operator === '??') return `(${left} ?? ${right})`;
        return node.operator === '&&'
          ? `(self::jsx_truthy(${left}) ? ${right} : ${left})`
          : `(self::jsx_truthy(${left}) ? ${left} : ${right})`;
      }
      case 'BinaryExpression': {
        const left = expression(node.left);
        const right = expression(node.right);
        if (node.operator === '===') return `self::jsx_equal(${left}, ${right})`;
        if (node.operator === '!==') return `(!self::jsx_equal(${left}, ${right}))`;
        if (['==', '!='].includes(node.operator) && (node.left.type === 'NullLiteral' || node.right.type === 'NullLiteral')) {
          return `(${left} ${node.operator === '==' ? '===' : '!=='} ${right})`;
        }
        if (node.operator === '+') return `self::jsx_add(${left}, ${right})`;
        if (!['==', '!=', '<', '<=', '>', '>=', '-', '*', '/', '%'].includes(node.operator)) unsupported(node);
        return `(${left} ${node.operator} ${right})`;
      }
      case 'UnaryExpression':
        if (node.operator === '!') return `(!self::jsx_truthy(${expression(node.argument)}))`;
        if (node.operator === 'typeof') return `self::jsx_typeof(${expression(node.argument)})`;
        if (['+', '-'].includes(node.operator)) return `(${node.operator}(${expression(node.argument)}))`;
        unsupported(node);
        break;
      case 'CallExpression':
      case 'OptionalCallExpression': return call(node);
      case 'JSXElement':
      case 'JSXFragment': return markup(node);
      default: unsupported(node);
    }
  };
  /** Compile a JSX child while preserving React's text and conditional semantics. */
  const child = (node) => {
    if (richChildren.has(node.start)) return `wp_kses_post(self::jsx_string(${expression(node)}))`;
    if (node.type === 'JSXText') {
      const lines = node.value.split(/\r\n|\n|\r/);
      const parts = lines.map((line, index) => {
        let text = line.replace(/\t/g, ' ');
        if (index > 0) text = text.replace(/^ +/, '');
        if (index < lines.length - 1) text = text.replace(/ +$/, '');
        return text;
      }).filter(Boolean);
      return quote(parts.join(' '));
    }
    if (node.type === 'JSXExpressionContainer') return node.expression.type === 'JSXEmptyExpression' ? "''" : child(node.expression);
    if (['JSXElement', 'JSXFragment'].includes(node.type)) return markup(node);
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
        node.callee.object.name === 'React' && node.callee.property.name === 'createElement') return expression(node);
    if (node.type === 'ConditionalExpression') {
      return `(self::jsx_truthy(${expression(node.test)}) ? ${child(node.consequent)} : ${child(node.alternate)})`;
    }
    if (node.type === 'LogicalExpression' && node.operator === '&&') {
      return `(self::jsx_truthy(${expression(node.left)}) ? ${child(node.right)} : self::jsx_child(${expression(node.left)}))`;
    }
    return `self::jsx_child(${expression(node)})`;
  };
  /** Compile JSX elements and fragments to PHP element rendering calls. */
  const markup = (node) => {
    if (node.type === 'JSXFragment') return concat(node.children.map(child));
    const opening = node.openingElement;
    if (opening.name.type !== 'JSXIdentifier') unsupported(opening.name);
    const name = opening.name.name;
    const imported = componentImports.get(name);
    const tag = imported ? null : /^[a-z]/.test(name) ? quote(name) : expression({ ...opening.name, type: 'Identifier' });
    const attributesParts = [];
    let inner;
    for (const attribute of opening.attributes) {
      if (attribute.type === 'JSXSpreadAttribute') {
        attributesParts.push(`(${expression(attribute.argument)} ?? [])`);
        continue;
      }
      const key = attribute.name.name;
      if (key === 'key' || key === 'ref') continue;
      const value = !attribute.value ? 'true' : attribute.value.type === 'JSXExpressionContainer'
        ? expression(attribute.value.expression) : expression(attribute.value);
      if (key === 'dangerouslySetInnerHTML') {
        if (node.children.some((item) => item.type !== 'JSXText' || item.value.trim())) unsupported(attribute, 'children with dangerouslySetInnerHTML');
        inner = `wp_kses_post((${value})['__html'] ?? '')`;
      } else {
        attributesParts.push(`[${quote(key)} => ${value}]`);
      }
    }
    const attrs = attributesParts.length ? `array_merge(${attributesParts.join(', ')})` : '[]';
    if (imported) {
      if (imported.specifier.type !== 'ImportDefaultSpecifier') unsupported(opening, 'named component import');
      if (inner || node.children.some((item) => item.type !== 'JSXText' || item.value.trim())) {
        unsupported(opening, 'children passed to an imported component');
      }
      const importer = sourceFile || path.join(componentDir, '__component__.jsx');
      const file = resolveComponentImport(importer, imported.request, componentRoots);
      const metadataPath = path.join(path.dirname(file), 'attributes.json');
      const metadata = fs.existsSync(metadataPath) ? JSON.parse(fs.readFileSync(metadataPath, 'utf8')) : {};
      const nested = compileJsxToPhp(fs.readFileSync(file, 'utf8'), {
        componentDir: path.dirname(file),
        componentName: name,
        componentRoots,
        sourceFile: file,
        activeFiles: active,
        richTextKeys: Object.keys(metadata).filter((key) => metadata[key]?.divi?.type === 'richtext'),
      });
      return `(static function ($props) {\n${nested}\n\t\treturn $html;\n\t})(${attrs})`;
    }
    return `self::jsx_element(${tag}, ${attrs}, ${inner ?? concat(node.children.map(child))})`;
  };
  /** Bind supported JavaScript declaration patterns to PHP values. */
  const bind = (pattern, value) => {
    if (pattern.type === 'Identifier') {
      const target = variable(pattern.name);
      bindings.set(pattern.name, target);
      return [`${target} = ${value};`];
    }
    if (pattern.type === 'AssignmentPattern') return bind(pattern.left, `(${value} ?? ${expression(pattern.right)})`);
    if (pattern.type === 'ObjectPattern') {
      return pattern.properties.flatMap((property) => {
        if (property.type !== 'ObjectProperty' || property.computed) unsupported(property);
        return bind(property.value, `((${value})[${quote(property.key.name ?? property.key.value)}] ?? null)`);
      });
    }
    unsupported(pattern);
  };
  const setup = [];
  /** Compile supported component statements into PHP lines. */
  const statementLines = (statement) => {
    if (statement.type === 'VariableDeclaration') {
      return statement.declarations.flatMap((declaration) => bind(declaration.id, expression(declaration.init)));
    }
    if (statement.type === 'ExpressionStatement' && statement.expression.type === 'AssignmentExpression' &&
        statement.expression.operator === '=' && statement.expression.left.type === 'Identifier') {
      return [`${expression(statement.expression.left)} = ${expression(statement.expression.right)};`];
    }
    if (statement.type === 'BreakStatement') return ['break;'];
    if (statement.type === 'BlockStatement') return statement.body.flatMap(statementLines);
    if (statement.type === 'IfStatement') {
      return [`if ( self::jsx_truthy(${expression(statement.test)}) ) {`,
        ...statementLines(statement.consequent).map((line) => `    ${line}`), '}',
        ...(statement.alternate ? ['else {', ...statementLines(statement.alternate).map((line) => `    ${line}`), '}'] : [])];
    }
    if (statement.type === 'SwitchStatement') {
      return [`switch (${expression(statement.discriminant)}) {`, ...statement.cases.flatMap((item) => [
        item.test ? `case ${expression(item.test)}:` : 'default:',
        ...item.consequent.flatMap(statementLines).map((line) => `    ${line}`),
      ]), '}'];
    }
    unsupported(statement);
  };
  for (const parameter of entry.params) setup.push(...bind(parameter, '$props'));
  let render;
  if (entry.body.type !== 'BlockStatement') {
    render = child(entry.body);
  } else {
    for (const statement of entry.body.body) {
      if (statement.type === 'ReturnStatement') {
        if (render) unsupported(statement, 'multiple returns');
        render = statement.argument ? child(statement.argument) : "''";
      } else {
        setup.push(...statementLines(statement));
      }
    }
  }
  if (render === undefined) throw new Error(`${componentName}: the component has no render return.`);
  return `${setup.map((line) => `\t\t${line}`).join('\n')}\n\t\t$html = ${render};`;
}

export const jsxPhpHelpers = `
    /**
     * Evaluate the truthiness used by supported JSX expressions.
     *
     * @param mixed $value Value to evaluate.
     * @return bool Whether the value is truthy.
     */
    private static function jsx_truthy( $value ): bool {
        return null !== $value && false !== $value && '' !== $value && 0 !== $value && 0.0 !== $value;
    }

    /**
     * Return the JavaScript-like type used by generated comparisons.
     *
     * @param mixed $value Value to classify.
     * @return string Type name.
     */
    private static function jsx_typeof( $value ): string {
        if ( is_bool( $value ) ) return 'boolean';
        if ( is_int( $value ) || is_float( $value ) ) return 'number';
        if ( is_string( $value ) ) return 'string';
        return 'object';
    }

    /**
     * Compare supported values using JavaScript-like strict equality.
     *
     * @param mixed $left First value.
     * @param mixed $right Second value.
     * @return bool Whether the values are equal.
     */
    private static function jsx_equal( $left, $right ): bool {
        return self::jsx_typeof( $left ) === self::jsx_typeof( $right ) &&
            ( is_numeric( $left ) && ! is_string( $left ) ? $left == $right : $left === $right );
    }

    /**
     * Convert a value to the string representation used in JSX.
     *
     * @param mixed $value Value to convert.
     * @return string Converted value.
     */
    private static function jsx_string( $value ): string {
        if ( null === $value ) return 'null';
        if ( is_bool( $value ) ) return $value ? 'true' : 'false';
        if ( is_object( $value ) || ( is_array( $value ) && $value && array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) ) return '[object Object]';
        if ( is_array( $value ) ) return implode( ',', array_map( static function ( $item ) {
            return null === $item ? '' : self::jsx_string( $item );
        }, $value ) );
        return (string) $value;
    }

    /**
     * Apply addition or string concatenation to supported JSX values.
     *
     * @param mixed $left First operand.
     * @param mixed $right Second operand.
     * @return mixed Sum or concatenated string.
     */
    private static function jsx_add( $left, $right ) {
        return is_string( $left ) || is_string( $right )
            ? self::jsx_string( $left ) . self::jsx_string( $right ) : $left + $right;
    }

    /**
     * Check an array or string for a value.
     *
     * @param mixed $value Array or string to search.
     * @param mixed $needle Value to find.
     * @return bool Whether the value is present.
     */
    private static function jsx_includes( $value, $needle ): bool {
        return is_array( $value ) ? in_array( $needle, $value, true )
            : false !== strpos( self::jsx_string( $value ), self::jsx_string( $needle ) );
    }

    /**
     * Count array items or the bytes in a converted string.
     *
     * @param mixed $value Value to measure.
     * @return int Array count or string length in bytes.
     */
    private static function jsx_length( $value ): int {
        return is_array( $value ) ? count( $value ) : strlen( self::jsx_string( $value ) );
    }

    /**
     * Render and escape a supported JSX child value.
     *
     * @param mixed $value Child value or array of children.
     * @return string Rendered child markup.
     * @throws \\UnexpectedValueException When an object is used as a child.
     */
    private static function jsx_child( $value ): string {
        if ( null === $value || is_bool( $value ) ) return '';
        if ( is_object( $value ) || ( is_array( $value ) && $value && array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) ) {
            throw new \\UnexpectedValueException( 'Objects cannot be rendered as component children.' );
        }
        if ( is_array( $value ) ) return implode( '', array_map( static function ( $item ) {
            return self::jsx_child( $item );
        }, $value ) );
        return esc_html( self::jsx_string( $value ) );
    }

    /**
     * Render a validated HTML element and its attributes.
     *
     * @param mixed $tag HTML tag name.
     * @param mixed $attrs Element attributes.
     * @param string $children Rendered child markup.
     * @return string Rendered element markup.
     * @throws \\UnexpectedValueException When the tag, attributes, or children are invalid.
     */
    private static function jsx_element( $tag, $attrs, string $children ): string {
        if ( ! is_string( $tag ) || ! preg_match( '/^[a-z][a-z0-9-]*$/i', $tag ) ) {
            throw new \\UnexpectedValueException( 'Invalid component tag.' );
        }
        $html = '<' . $tag;
        foreach ( $attrs ?? [] as $name => $value ) {
            if ( in_array( $name, [ 'key', 'ref', 'children' ], true ) || null === $value ) continue;
            // Event handlers run in the browser and must not become HTML attributes.
            if ( preg_match( '/^on[A-Z]/', $name ) ) continue;
            if ( 'dangerouslySetInnerHTML' === $name ) {
                if ( '' !== $children ) throw new \\UnexpectedValueException( 'Raw HTML cannot be combined with children.' );
                $children = wp_kses_post( $value['__html'] ?? '' );
                continue;
            }
            $name = [ 'className' => 'class', 'htmlFor' => 'for', 'tabIndex' => 'tabindex' ][$name] ?? $name;
            if ( ! preg_match( '/^[a-zA-Z_:][a-zA-Z0-9_:.-]*$/', $name ) ) {
                throw new \\UnexpectedValueException( 'Invalid component attribute.' );
            }
            if ( 'style' === $name ) {
                $styles = [];
                // Keep supported unitless numeric styles free of pixel units.
                $unitless = [ 'opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'gridRow', 'gridColumn', 'zoom' ];
                foreach ( $value as $property => $style ) {
                    if ( null === $style || is_bool( $style ) || '' === $style ) continue;
                    $css = preg_replace_callback( '/[A-Z]/', static function ( $match ) { return '-' . strtolower( $match[0] ); }, $property );
                    if ( 'ms-' === substr( $css, 0, 3 ) ) $css = '-' . $css;
                    $suffix = is_numeric( $style ) && ! is_string( $style ) && 0 != $style &&
                        ! in_array( $property, $unitless, true ) && '--' !== substr( $property, 0, 2 ) ? 'px' : '';
                    $styles[] = $css . ': ' . self::jsx_string( $style ) . $suffix . ';';
                }
                if ( ! $styles ) continue;
                $value = implode( ' ', $styles );
            }
            if ( is_bool( $value ) ) {
                if ( in_array( $name, [ 'disabled', 'checked', 'selected', 'multiple', 'required', 'hidden', 'readOnly', 'autofocus', 'controls', 'loop', 'muted', 'open', 'download', 'capture' ], true ) ) {
                    if ( $value ) $html .= ' ' . $name . '=""';
                    continue;
                }
                if ( 'aria-' !== substr( $name, 0, 5 ) && 'data-' !== substr( $name, 0, 5 ) ) continue;
            }
            $escaped = in_array( $name, [ 'href', 'src', 'action', 'poster' ], true )
                ? esc_url( self::jsx_string( $value ) ) : esc_attr( self::jsx_string( $value ) );
            $html .= ' ' . $name . '="' . $escaped . '"';
        }
        $html .= '>';
        return in_array( strtolower( $tag ), [ 'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr' ], true )
            ? $html : $html . $children . '</' . $tag . '>';
    }
`;
