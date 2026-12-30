// .storybook/addons/attribute-builder/sections.jsx
import React from 'react';
import builderConfig from './builder.json';
import { isBooleanDefaultField, parseAttrsFields, ROOT_ATTRS_KEY } from './formModel.js';
import { validateClassnames } from '../../utils/classnameRules.js';
import { validateStyle } from '../../utils/interpolation.js';
import { ClassnamesEditor } from '../shared/ClassnamesEditor.jsx';
import { conditionGroup, conditionRules } from '../../utils/conditions.js';
import { fieldStyle, inputStyle, fieldsetStyle, legendStyle } from './styles.js';

/** Read field metadata from the builder configuration. */
const fieldMeta = (name) => builderConfig.fields?.[name] || {};
/** Read configured section metadata or use its enabled default. */
const sectionMeta = (name) =>
  builderConfig.sections?.[name] || { enabled: true, legend: name };

const SECTION_FIELDS = {
  core: [
    'key',
    'label',
    'type',
    'priority',
    'category',
    'control',
    'attrRequired',
    'description',
    'defaultValueText',
  ],
  options: ['optionsText', 'labelsText'],
  condition: ['ifArg', 'ifOperator', 'ifValueText'],
  validation: [
    'validationType',
    'validationDomain',
    'allowRelative',
    'required',
    'itemField',
  ],
  divi: ['diviType', 'diviGroup', 'diviD4Name', 'diviD4Expand'],
  attrs: ['attrsClassnamesText', 'attrsId', 'attrsD4', 'attrsStyleText'],
};

const DEFAULT_SECTION_BY_FIELD = Object.entries(SECTION_FIELDS).reduce(
  (map, [sectionName, names]) => {
    names.forEach((name) => {
      map[name] = sectionName;
    });
    return map;
  },
  {}
);

/** Resolve a field's configured section or its built-in fallback. */
function resolveFieldSection(name) {
  const configured = fieldMeta(name).section;
  if (typeof configured === 'string' && configured.trim() !== '') {
    return configured.trim();
  }
  return DEFAULT_SECTION_BY_FIELD[name] || 'core';
}

/** Order configured fields first and append any built-in fields not listed there. */
function getOrderedSectionFields(sectionName) {
  const jsonKeys = Object.keys(builderConfig.fields || {}).filter(
    (name) => resolveFieldSection(name) === sectionName
  );
  const remaining = (SECTION_FIELDS[sectionName] || []).filter(
    (name) => resolveFieldSection(name) === sectionName && !jsonKeys.includes(name)
  );
  const combined = [...jsonKeys, ...remaining];

  return combined
    .map((name, index) => ({
      name,
      index,
      priority: fieldMeta(name).priority ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((entry) => entry.name);
}

/** Render configured choices as option elements. */
function renderOptions(name) {
  const options = fieldMeta(name).options || [];
  return options.map((opt) => {
    const value = typeof opt === 'string' ? opt : opt.value;
    const text = typeof opt === 'string' ? opt : opt.label ?? opt.value;
    return (
      <option key={value} value={value}>
        {text}
      </option>
    );
  });
}

/** Render a configured field label with optional required marker and docs link. */
function FieldHeading({ name, suffix = '', required = false }) {
  const meta = fieldMeta(name);
  const text = `${meta.label || name}${suffix}`;
  const url = meta.docsUrl?.trim();
  const linkLabel = meta.docsLabel?.trim() || 'Docs';
  const heading = (
    <span>
      {required && <><span aria-hidden="true" style={{ color: '#b42318' }}>*</span>{'\u00a0'}</>}
      {text}
    </span>
  );

  if (!url) {
    return heading;
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        justifyContent: 'flex-start',
        alignItems: 'baseline',
        gap: 6,
      }}
    >
      {heading}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        style={{ fontSize: 11, fontWeight: 400 }}
      >
        {linkLabel}
      </a>
    </span>
  );
}

/** Render the attribute target selector, including custom-arg editing. */
function TargetArgField({ form, update, attrKeys, projectKeys = [] }) {
  const [isCustom, setIsCustom] = React.useState(false);
  React.useEffect(() => setIsCustom(false), [form.key]);
  const keys = form.ifSource === 'project' ? projectKeys : attrKeys;
  const showCustom = isCustom || (form.ifArg !== '' && !keys.includes(form.ifArg));
  const selected = showCustom ? 'custom' : form.ifArg ? `${form.ifSource === 'project' ? 'project' : 'key'}:${form.ifArg}` : 'none';

  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <label style={fieldStyle}>
        <FieldHeading name="ifArg" />
        <select
          style={inputStyle}
          value={selected}
          onChange={(e) => {
            const value = e.target.value;
            if (value === 'custom') {
              setIsCustom(true);
              update('ifSource', '');
              update('ifArg', showCustom ? form.ifArg : '');
            } else {
              setIsCustom(false);
              const projectSource = value.startsWith('project:');
              update('ifSource', projectSource ? 'project' : '');
              update('ifArg', value === 'none' ? '' : value.slice(projectSource ? 8 : 4));
            }
          }}
        >
          <option value="none">Select an attribute</option>
          {attrKeys.map((key) => (
            <option key={key} value={`key:${key}`}>{key}</option>
          ))}
          {projectKeys.length > 0 && <optgroup label="Project attributes">
            {projectKeys.map((key) => <option key={key} value={`project:${key}`}>{key}</option>)}
          </optgroup>}
          <option value="custom">Custom target arg</option>
        </select>
      </label>
      {showCustom && (
        <label style={fieldStyle}>
          Custom target arg
          <input
            style={inputStyle}
            value={form.ifArg}
            onChange={(e) => update('ifArg', e.target.value)}
            placeholder={fieldMeta('ifArg').placeholder}
          />
        </label>
      )}
    </div>
  );
}

/** Render the class-name editor and its validation state. */
function AttributeClassnamesField({ form, update, attrKeys = [], projectKeys = [] }) {
  const isRoot = form.key === ROOT_ATTRS_KEY;
  let classnames;
  try {
    classnames = parseAttrsFields(form.attrsClassnamesText, '', '')?.classnames;
  } catch (error) {
    return (
      <label style={fieldStyle}>
        <FieldHeading name="attrsClassnamesText" />
        <textarea style={inputStyle} value={form.attrsClassnamesText} onChange={(e) => update('attrsClassnamesText', e.target.value)} />
        <small role="status" style={{ color: '#b42318' }}>{error.message}</small>
      </label>
    );
  }
  const entries = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return (
    <div style={fieldStyle}>
      <FieldHeading name="attrsClassnamesText" />
      <ClassnamesEditor
        entries={entries}
        onChange={(next) => update('attrsClassnamesText', JSON.stringify(next, null, 2))}
        attributeKeys={attrKeys}
        projectKeys={projectKeys}
        defaultAttribute={isRoot ? '' : form.key}
        allowAttributeSelection={isRoot}
        staticPlaceholder="class-name"
        validateEntry={(entry) => {
          const error = validateClassnames([entry], { root: isRoot });
          if (error) return error;
          if (entry && typeof entry === 'object' && conditionGroup(entry)) {
            for (const condition of conditionRules(entry)) {
              if (!(condition.source === 'project' ? projectKeys : attrKeys).includes(condition.attr)) {
                return `Unknown controlling attribute: "${condition.attr}".`;
              }
            }
          }
          return typeof entry === 'object' && entry && (entry.source === 'project'
            ? !projectKeys.includes(entry.attr) : isRoot && entry.attr !== undefined && !attrKeys.includes(entry.attr))
            ? `Unknown controlling attribute: "${entry.attr}".` : null;
        }}
      />
    </div>
  );
}

/** Render the control appropriate for one configured form field. */
function renderField(name, form, update, attrKeys = [], d4Placeholder, projectKeys = []) {
  const meta = fieldMeta(name);

  if (Array.isArray(meta.options) && meta.options.length > 0) {
    const optionValues = meta.options.map((opt) =>
      typeof opt === 'string' ? opt : opt.value
    );
    const currentValue = form[name] ?? '';
    const hasCustomValue =
      currentValue !== '' && !optionValues.includes(currentValue);

    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <select
          style={inputStyle}
          value={currentValue}
          onChange={(e) => update(name, e.target.value)}
        >
          {hasCustomValue && (
            <option value={currentValue}>{currentValue}</option>
          )}
          {renderOptions(name)}
        </select>
      </label>
    );
  }

  if (name === 'key' || name === 'label') {
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} suffix=" (required)" required />
        <input
          style={inputStyle}
          value={form[name]}
          onChange={(e) => update(name, e.target.value)}
          placeholder={meta.placeholder}
          required
          pattern=".*\S.*"
        />
      </label>
    );
  }

  if (name === 'priority') {
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <input
          style={inputStyle}
          type="number"
          min="1"
          value={form.priority}
          onChange={(e) => update('priority', e.target.value)}
          placeholder={meta.placeholder}
        />
      </label>
    );
  }

  if (name === 'attrRequired' || name === 'allowRelative' || name === 'required') {
    return (
      <label
        key={name}
        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}
      >
        <input
          type="checkbox"
          checked={form[name]}
          onChange={(e) => update(name, e.target.checked)}
        />
        <FieldHeading name={name} />
      </label>
    );
  }

  if (name === 'description') {
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} suffix=" (required)" required />
        <textarea
          style={inputStyle}
          rows={2}
          value={form.description}
          onChange={(e) => update('description', e.target.value)}
          placeholder={meta.placeholder}
          required
        />
      </label>
    );
  }

  if (name === 'defaultValueText') {
    if (isBooleanDefaultField(form)) {
      const isTrue = String(form.defaultValueText).trim().toLowerCase() === 'true';
      return (
        <div key={name} style={fieldStyle}>
          <FieldHeading name={name} suffix=" (boolean)" />
          <button
            type="button"
            role="switch"
            aria-checked={isTrue}
            onClick={() => update('defaultValueText', isTrue ? 'false' : 'true')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              width: 'fit-content',
              padding: '3px 8px 3px 3px',
              borderRadius: 999,
              border: '1px solid #c9d1d9',
              background: isTrue ? '#029cfd' : '#e6ebf1',
              color: isTrue ? '#fff' : '#2e3438',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: '#fff',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.2)',
                transform: isTrue ? 'translateX(2px)' : 'translateX(0)',
                transition: 'transform 120ms ease',
              }}
            />
            <span>{isTrue ? 'True' : 'False'}</span>
          </button>
        </div>
      );
    }

    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading
          name={name}
          suffix={` (${form.type === 'array' || form.type === 'object' ? 'JSON' : form.type})`}
        />
        <textarea
          style={inputStyle}
          rows={2}
          value={form.defaultValueText}
          onChange={(e) => update('defaultValueText', e.target.value)}
          placeholder={
            form.type === 'array'
              ? '[]'
              : form.type === 'object'
                ? '{}'
                : meta.placeholder
          }
        />
      </label>
    );
  }

  if (name === 'optionsText' || name === 'labelsText') {
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <textarea
          style={inputStyle}
          rows={3}
          value={form[name]}
          onChange={(e) => update(name, e.target.value)}
          placeholder={meta.placeholder}
        />
      </label>
    );
  }

  if (name === 'ifArg') {
    return <TargetArgField key={name} form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys} />;
  }

  if (name === 'ifValueText') {
    if (form.ifOperator === 'isEmpty' || form.ifOperator === 'isNotEmpty') return null;
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <input
          style={inputStyle}
          value={form.ifValueText}
          onChange={(e) => update('ifValueText', e.target.value)}
          placeholder={
            form.ifOperator === 'truthy' || form.ifOperator === 'exists'
              ? 'true (or false)'
              : meta.placeholder
          }
        />
      </label>
    );
  }

  if (name === 'itemField') {
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <input
          style={inputStyle}
          value={form.itemField}
          onChange={(e) => update('itemField', e.target.value)}
          disabled={form.type !== 'array'}
          placeholder={meta.placeholder}
        />
      </label>
    );
  }

  if (name === 'attrsClassnamesText') {
    return <AttributeClassnamesField key={`${name}:${form.key}`} form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys} />;
  }

  if (name === 'attrsStyleText') {
    let style;
    let error;
    try {
      style = parseAttrsFields('', '', form[name])?.style;
      if (style) error = validateStyle(style,
        [...attrKeys, ...(form.key && form.key !== ROOT_ATTRS_KEY ? [form.key] : [])], Object.fromEntries(
        projectKeys.map((key) => [key.slice('project.'.length), null])
      ));
    } catch (err) {
      error = err.message;
    }
    return (
      <label key={name} style={fieldStyle}>
        <FieldHeading name={name} />
        <textarea
          style={{ ...inputStyle, fontFamily: 'monospace' }}
          rows={name === 'attrsClassnamesText' ? 3 : 2}
          value={form[name]}
          onChange={(e) => update(name, e.target.value)}
          onBlur={() => {
            if (style) update(name, JSON.stringify(style, null, 2));
          }}
          placeholder={meta.placeholder}
        />
        <small>Style values can be literals, {'{{attributeName}}'} bindings, or conditional rules with value and a single condition, all (AND), or any (OR) group.</small>
        {error && <small role="status" style={{ color: '#b42318' }}>{error}</small>}
      </label>
    );
  }

  return (
    <label key={name} style={fieldStyle}>
      <FieldHeading name={name} />
      <input
        style={inputStyle}
        value={form[name]}
        onChange={(e) => update(name, e.target.value)}
        placeholder={name === 'attrsD4' ? d4Placeholder || meta.placeholder : meta.placeholder}
      />
    </label>
  );
}

/** Render an enabled section and its fields as a fieldset. */
function SectionFieldset({ sectionName, form, update, attrKeys, projectKeys, d4Placeholder, diviEnabled = false }) {
  const sec = sectionMeta(sectionName);
  if (!sec.enabled) return null;

  const fields = getOrderedSectionFields(sectionName)
    .filter((name) => name !== 'attrsD4' || diviEnabled && form.key === ROOT_ATTRS_KEY);
  return (
    <fieldset style={fieldsetStyle}>
      <legend style={legendStyle}>{sec.legend}</legend>
      {fields.map((name) => renderField(name, form, update, attrKeys, d4Placeholder, projectKeys))}
    </fieldset>
  );
}

/** Render core attribute fields. */
export function CoreControlSection({ form, update }) {
  return <SectionFieldset sectionName="core" form={form} update={update} />;
}

/** Render options and conditional-visibility fields. */
export function OptionsAndConditionSection({ form, update, attrKeys, projectKeys }) {
  const optSec = sectionMeta('options');
  const condSec = sectionMeta('condition');
  if (!optSec.enabled && !condSec.enabled) return null;

  return (
    <div style={{ display: 'grid', gap: 10, width: '100%', minWidth: 0 }}>
      <SectionFieldset
        sectionName="options"
        form={form}
        update={update}
        attrKeys={attrKeys}
        projectKeys={projectKeys}
      />
      <SectionFieldset
        sectionName="condition"
        form={form}
        update={update}
        attrKeys={attrKeys}
        projectKeys={projectKeys}
      />
    </div>
  );
}

/** Render validation metadata fields. */
export function ValidationSection({ form, update }) {
  return <SectionFieldset sectionName="validation" form={form} update={update} />;
}

/** Render Divi mapping fields. */
export function DiviMappingSection({ form, update }) {
  return <SectionFieldset sectionName="divi" form={form} update={update} />;
}

/** Render root and element HTML attribute fields. */
export function HtmlAttrsSection({ form, update, attrKeys, projectKeys, componentDir = '', diviEnabled = false }) {
  const directory = componentDir.trim().replace(/[/\\]+$/, '').split(/[/\\]/).at(-1);
  const name = directory && directory !== '.' && directory !== '..'
    ? directory.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[-\s]+/g, '_').toLowerCase()
    : '';
  return <SectionFieldset sectionName="attrs" form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys}
    diviEnabled={diviEnabled} d4Placeholder={name ? `et_pb_ca_${name}` : ''} />;
}
