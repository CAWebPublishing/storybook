import React from 'react';
import { CONDITION_OPERATORS, conditionGroup, conditionRules } from '../../utils/conditions.js';
import { getClassRuleOperator, setClassRuleOperator } from '../element-builder/treeModel.js';
import { RuleValueInput } from './RuleValueInput.jsx';
import { fieldStyle, inputStyle } from './styles.js';

/** Switch group modes without changing expected values or classname output fields. */
function withMatch(rule, mode, defaultAttribute, defaultSource, retainAttribute) {
  const group = conditionGroup(rule);
  const { all, any, attr, source, ...fields } = rule;
  const rest = Object.fromEntries(Object.entries(fields).filter(([key]) => !CONDITION_OPERATORS.includes(key)));
  const single = Object.fromEntries(Object.entries(rule).filter(([key]) =>
    ['attr', 'source', ...CONDITION_OPERATORS].includes(key)));
  if (!group && !single.attr && defaultAttribute) {
    single.attr = defaultAttribute;
    if (defaultSource === 'project') single.source = 'project';
  }
  const conditions = group ? conditionRules(rule) : [single];
  if (mode === 'single') return { ...rest, ...(conditions[0] || { attr: '', when: '' }) };
  return {
    ...rest,
    ...(retainAttribute && attr !== undefined ? { attr } : {}),
    ...(retainAttribute && source !== undefined ? { source } : {}),
    [mode]: conditions,
  };
}

/** Edit one typed condition using component, project, or repeat-item attributes. */
function ConditionFields({ rule, onChange, attributeKeys, projectKeys, prefix, valuePrefix = prefix, showAttribute, repeatScope }) {
  const label = (name, context = prefix) => context ? `${context} ${name.toLowerCase()}` : name;
  const keys = rule.source === 'project' ? projectKeys : attributeKeys;
  const operator = getClassRuleOperator(rule);
  return (
    <>
      {showAttribute && (
        <label style={fieldStyle}>
          {label('Attribute')}
          <select style={inputStyle} value={`${rule.source === 'project' ? 'project' : 'component'}:${rule.attr || ''}`}
            onChange={(event) => {
              const projectSource = event.target.value.startsWith('project:');
              const { source, ...rest } = rule;
              onChange({ ...rest, attr: event.target.value.slice(projectSource ? 8 : 10),
                ...(projectSource ? { source: 'project' } : {}) });
            }}>
            <option value="component:">Select an attribute</option>
            {rule.attr && !keys.includes(rule.attr) &&
              <option value={`${rule.source === 'project' ? 'project' : 'component'}:${rule.attr}`}>{rule.attr} (not in attributes)</option>}
            {attributeKeys.map((key) => <option key={key} value={`component:${key}`}>{key}</option>)}
            {projectKeys.length > 0 && <optgroup label="Project attributes">
              {projectKeys.map((key) => <option key={key} value={`project:${key}`}>{key}</option>)}
            </optgroup>}
            {repeatScope && rule.attr !== 'item.' && <option value="component:item.">Other item field...</option>}
          </select>
        </label>
      )}
      {showAttribute && repeatScope && rule.source !== 'project' && rule.attr?.startsWith('item.') && (
        <label style={fieldStyle}>
          {prefix === 'Visibility' ? 'Item field' : label('Item field')}
          <input style={inputStyle} value={rule.attr.slice(5)} placeholder="external"
            onChange={(event) => onChange({ ...rule, attr: `item.${event.target.value}` })} />
        </label>
      )}
      <label style={fieldStyle}>
        {label('Operator')}
        <select style={inputStyle} value={operator}
          onChange={(event) => onChange(setClassRuleOperator(rule, event.target.value))}>
          {!operator && <option value="" disabled>Select an operator</option>}
          <option value="when">Equal to</option>
          <option value="notWhen">Not equal to</option>
          <option value="isEmpty">Array is empty</option>
          <option value="isNotEmpty">Array is not empty</option>
          <option value="includes">Array includes value</option>
          {operator === 'both' && <option value="both" disabled>Equal and not equal (existing rule)</option>}
        </select>
      </label>
      {['when', 'notWhen', 'includes'].filter((key) => Object.hasOwn(rule, key)).map((key) => (
        <RuleValueInput key={key} value={rule[key]}
          label={label(key === 'when' ? 'When equal to' : key === 'notWhen' ? 'When not equal to' : 'When array includes', valuePrefix)}
          onChange={(value) => onChange({ ...rule, [key]: value })} />
      ))}
    </>
  );
}

/** Share AND/OR condition editing between classnames and element/HTML attribute visibility. */
export function ConditionsEditor({
  rule, onChange, attributeKeys = [], projectKeys = [], prefix = '', valuePrefix = prefix, showAttribute = true,
  defaultAttribute = '', defaultSource, retainAttribute = false, repeatScope, readOnly = false,
}) {
  const group = conditionGroup(rule);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <label style={fieldStyle}>
        {prefix ? `${prefix} match` : 'Match'}
        <select style={inputStyle} value={group || 'single'} disabled={readOnly}
          onChange={(event) => onChange(withMatch(rule, event.target.value, defaultAttribute, defaultSource, retainAttribute))}>
          <option value="single">Single condition</option>
          <option value="all">Match all (AND)</option>
          <option value="any">Match any (OR)</option>
        </select>
      </label>
      {group ? (
        <>
          {conditionRules(rule).map((condition, index) => (
            <fieldset key={index} disabled={readOnly} style={{ display: 'grid', gap: 6, minWidth: 0 }}>
              <legend>Condition {index + 1}</legend>
              <ConditionFields rule={condition} attributeKeys={attributeKeys} projectKeys={projectKeys}
                prefix={`Condition ${index + 1}`} showAttribute repeatScope={repeatScope}
                onChange={(next) => onChange({ ...rule,
                  [group]: conditionRules(rule).map((entry, i) => i === index ? next : entry) })} />
              {!readOnly && <button type="button" style={{ justifySelf: 'center', width: 'auto' }}
                aria-label={`Remove condition ${index + 1}`}
                onClick={() => onChange({ ...rule, [group]: conditionRules(rule).filter((_, i) => i !== index) })}>
                Remove condition
              </button>}
            </fieldset>
          ))}
          {!readOnly && <button type="button" style={{ justifySelf: 'center', width: 'auto' }}
            onClick={() => onChange({ ...rule, [group]: [...conditionRules(rule), { attr: '', when: '' }] })}>
            + Add condition
          </button>}
        </>
      ) : <ConditionFields rule={rule} onChange={onChange} attributeKeys={attributeKeys}
        projectKeys={projectKeys} prefix={prefix} valuePrefix={valuePrefix} showAttribute={showAttribute} repeatScope={repeatScope} />}
    </div>
  );
}
