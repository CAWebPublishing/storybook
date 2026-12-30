import React from 'react';
import { conditionGroup } from '../../utils/conditions.js';
import { ConditionsEditor } from './ConditionsEditor.jsx';
import { fieldStyle, inputStyle } from './styles.js';

const itemStyle = { display: 'grid', gap: 2 };

/** Edit static and conditional class-name rules. */
export function ClassnamesEditor({
  entries, onChange, attributeKeys = [], projectKeys = [], defaultAttribute = '', defaultSource, allowAttributeSelection = true,
  repeatScope,
  staticPlaceholder = 'class-name or class-{{attrKey}}', validateEntry, readOnly = false,
}) {
  const updateEntry = (index, update) => onChange(entries.map((entry, i) => i === index ? update(entry) : entry));
  return (
    <fieldset disabled={readOnly} style={{ display: 'grid', gap: 6, border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {entries.map((entry, index) => {
        const conditional = entry && typeof entry === 'object' && !Array.isArray(entry);
        const error = validateEntry(entry);
        return (
          <div key={index} style={itemStyle}>
            <div style={{ display: 'flex', gap: 4 }}>
              <label style={fieldStyle}>
                Class {index + 1} type
                <select
                  style={inputStyle}
                  value={conditional ? 'conditional' : 'static'}
                  onChange={(e) => updateEntry(index, () => e.target.value === 'conditional' ? { when: '', class: '' } : '')}
                >
                  <option value="static">Static</option>
                  <option value="conditional">Conditional</option>
                </select>
              </label>
              {!readOnly && <button type="button" style={{ alignSelf: 'flex-end' }} aria-label={`Remove class ${index + 1}`} onClick={() => onChange(entries.filter((_, i) => i !== index))}>
                ×
              </button>}
            </div>
            {conditional ? (
              <>
                {allowAttributeSelection || projectKeys.length > 0 ? (
                  <label style={fieldStyle}>
                    {conditionGroup(entry) ? 'Template value attribute' : 'Attribute'}
                    <select
                      style={inputStyle}
                      value={entry.attr && projectKeys.length
                        ? `${entry.source === 'project' ? 'project' : 'component'}:${entry.attr}` : entry.attr || ''}
                      onChange={(e) => updateEntry(index, (rule) => {
                        const { attr, source, ...rest } = rule;
                        if (!e.target.value) return rest;
                        const projectSource = projectKeys.length > 0 && e.target.value.startsWith('project:');
                        const value = projectKeys.length ? e.target.value.slice(projectSource ? 8 : 10) : e.target.value;
                        return { ...rest, attr: value, ...(projectSource ? { source: 'project' } : {}) };
                      })}
                    >
                      <option value="">{defaultAttribute ? `Use default (${defaultAttribute})` : 'Select an attribute'}</option>
                      {entry.attr && !(entry.source === 'project' ? projectKeys : attributeKeys).includes(entry.attr) &&
                        <option value={projectKeys.length ? `${entry.source === 'project' ? 'project' : 'component'}:${entry.attr}` : entry.attr}>{entry.attr} (not in attributes)</option>}
                      {allowAttributeSelection && attributeKeys.map((key) =>
                        <option key={key} value={projectKeys.length ? `component:${key}` : key}>{key}</option>)}
                      {projectKeys.length > 0 && <optgroup label="Project attributes">
                        {projectKeys.map((key) => <option key={key} value={`project:${key}`}>{key}</option>)}
                      </optgroup>}
                    </select>
                  </label>
                ) : <small>Controlling attribute: {defaultAttribute || 'Enter an attribute key'}</small>}
                <ConditionsEditor rule={entry} showAttribute={false} retainAttribute
                  attributeKeys={attributeKeys} projectKeys={projectKeys} defaultAttribute={defaultAttribute}
                  defaultSource={defaultSource} repeatScope={repeatScope} readOnly={readOnly}
                  onChange={(next) => updateEntry(index, () => next)} />
                <label style={fieldStyle}>
                  Class name (optional {'{{value}}'})
                  <input
                    style={inputStyle}
                    value={entry.template ?? entry.class ?? ''}
                    placeholder="class-name or class-{{value}}"
                    onChange={(e) => updateEntry(index, (rule) => ({
                      ...rule,
                      [Object.hasOwn(rule, 'template') ? 'template' : 'class']: e.target.value,
                    }))}
                  />
                </label>
              </>
            ) : (
              <label style={fieldStyle}>
                Class name
                <input
                  style={inputStyle}
                  value={typeof entry === 'string' ? entry : JSON.stringify(entry)}
                  placeholder={staticPlaceholder}
                  onChange={(e) => updateEntry(index, () => e.target.value)}
                />
              </label>
            )}
            {error && <small role="status" style={{ color: '#b42318' }}>{error}</small>}
          </div>
        );
      })}
      {!readOnly && <button type="button" style={{ justifySelf: 'center', width: 'auto' }} onClick={() => onChange([...entries, ''])}>+ Add Class</button>}
    </fieldset>
  );
}
