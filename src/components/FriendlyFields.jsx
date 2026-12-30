import React, { useEffect, useState } from 'react';
import { includeConditionalArg } from 'storybook/internal/csf';
import { buildArgs, buildArgTypes, PROJECT_CONDITION_GLOBAL } from '../utils/buildArgTypes.js';
import { getAttributeFields } from '../utils/attributeFields.js';
import IconPicker from './IconPicker.jsx';

/** Create independent new-item values from declared field-template defaults. */
function newItem(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([, definition]) => definition.defaultValue !== undefined)
    .map(([key, definition]) => [key, structuredClone(definition.defaultValue)]));
}

/** Edit an object or array while reporting incomplete JSON explicitly. */
function JsonField({ name, value, onChange, onError, idPrefix }) {
  const serialized = JSON.stringify(value, null, 2) ?? '';
  const [text, setText] = useState(serialized);
  const [error, setError] = useState('');
  useEffect(() => {
    setText(serialized);
    setError('');
    onError(name, '');
  }, [serialized]);
  useEffect(() => () => onError(name, ''), [name]);
  return <>
    <textarea className="form-control" id={`${idPrefix}-${name}`} rows={5} value={text}
      aria-invalid={!!error} onChange={(event) => {
        setText(event.target.value);
        let parsed;
        try { parsed = JSON.parse(event.target.value); } catch (cause) {
          const message = `Invalid ${name} JSON: ${cause.message}`;
          setError(message);
          onError(name, message);
          return;
        }
        setError('');
        onError(name, '');
        onChange({ [name]: parsed });
      }} />
    {error && <p className="text-danger mt-2" role="alert">{error}</p>}
  </>;
}

/** Edit structured array entries and nested children without requiring raw JSON. */
function ArrayFields({ items, onChange, name, fields, project, onError, indices = [], label = 'Items', description,
  icons, idPrefix, itemLabel, childLabel }) {
  if (!Array.isArray(items)) {
    return <div className="mb-3">
      <p className="text-danger">{label} must be an array. Correct them in Controls or reset this list.</p>
      <button type="button" className="btn btn-outline-secondary" onClick={() => onChange([])}>Reset {label.toLowerCase()}</button>
    </div>;
  }
  /** Replace one entry while retaining its other fields and nested children. */
  const update = (index, patch) => onChange(items.map((item, position) => position === index ? { ...item, ...patch } : item));
  return <fieldset className="mb-3">
    <legend className="h5">{label}</legend>
    {description && <p className="form-text">{description}</p>}
    {!items.length && <p className="text-muted">No {label.toLowerCase()} yet.</p>}
    {items.map((item, index) => {
      const path = `${name}-${index}`;
      const itemIndices = [...indices, index];
      const position = itemIndices.map((part) => part + 1).join('.');
      const valid = item && typeof item === 'object' && !Array.isArray(item);
      const entryLabel = indices.length ? childLabel : itemLabel;
      return <details key={path} className="border rounded p-3 mb-3">
        <summary className="h6">{entryLabel} {position}{valid && typeof item.label === 'string' && item.label.trim()
          ? `: ${item.label}` : ''}</summary>
        <div className="mt-3">
          {valid ? <MetadataFields values={item} attributes={fields} project={project} prefix={`${path}-`}
            indices={itemIndices} onChange={(patch) => update(index, patch)} onError={onError}
            icons={icons} idPrefix={idPrefix} itemLabel={itemLabel} childLabel={childLabel} />
            : <p className="text-danger">This entry must be an object. Correct it in Controls or remove it.</p>}
          <button type="button" className="btn btn-outline-danger btn-sm" aria-label={`Remove ${entryLabel.toLowerCase()} ${position}`}
            onClick={() => onChange(items.filter((entry, position) => position !== index))}>
            Remove item
          </button>
        </div>
      </details>;
    })}
    <button type="button" className="btn btn-outline-primary" aria-label={indices.length
      ? `Add ${childLabel.toLowerCase()} to ${indices.map((part) => part + 1).join('.')}` : `Add ${itemLabel.toLowerCase()}`}
      onClick={() => onChange([...items, newItem(fields)])}>
      Add {(indices.length ? childLabel : itemLabel).toLowerCase()}
    </button>
  </fieldset>;
}

/** Use the configured Control widget, preserving typed option values. */
function MetadataControl({ name, definition, config, value, onChange, onError, enclosingFields, indices, project,
  icons, idPrefix, itemLabel, childLabel }) {
  const control = typeof config.control === 'object' ? config.control : { type: config.control };
  const type = control.type;
  const id = `${idPrefix}-${name}`;
  const options = config.options || [];
  const fields = getAttributeFields(definition, enclosingFields);
  if (type === 'object' && fields) {
    if (definition.type === 'array') return <ArrayFields items={value === undefined ? [] : value} name={name}
      fields={fields} label={definition.label} description={definition.description} indices={indices}
      project={project} onError={onError} onChange={(items) => onChange({ [name]: items })}
      icons={icons} idPrefix={idPrefix} itemLabel={itemLabel} childLabel={childLabel} />;
    if (definition.type === 'object') {
      if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) {
        return <div>
          <p className="text-danger">This value must be an object. Correct it in Controls or reset it.</p>
          <button type="button" onClick={() => onChange({ [name]: newItem(fields) })}>Reset {definition.label}</button>
        </div>;
      }
      return <fieldset>
        <legend className="h5">{definition.label}</legend>
        <MetadataFields attributes={fields} values={value ?? {}}
          prefix={`${name}-`} indices={indices} project={project} onError={onError}
          icons={icons} idPrefix={idPrefix} itemLabel={itemLabel} childLabel={childLabel}
          onChange={(patch) => onChange({ [name]: { ...value, ...patch } })} />
      </fieldset>;
    }
  }
  /** Resolve friendly option labels without converting the stored values. */
  const optionLabel = (option) => control.labels?.[String(option)] ?? definition.labels?.[String(option)] ?? String(option);
  /** Compare JSON option values consistently with project-value validation. */
  const sameOption = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  if (['select', 'multi-select', 'radio', 'inline-radio', 'check', 'inline-check'].includes(type) && !options.length) {
    return <p className="text-danger" role="alert">Add choices for this control in Attribute Builder.</p>;
  }
  if (['select', 'multi-select'].includes(type)) {
    const multiple = type === 'multi-select';
    const selected = multiple && Array.isArray(value)
      ? options.flatMap((option, index) => value.some((entry) => sameOption(entry, option)) ? [String(index)] : [])
      : options.findIndex((option) => sameOption(option, value));
    return <select className="form-select" id={id} multiple={multiple} value={selected}
      onChange={(event) => onChange({ [name]: multiple
        ? Array.from(event.target.selectedOptions, (option) => options[Number(option.value)])
        : options[Number(event.target.value)] })}>
      {!multiple && <option value={-1} disabled={definition.required === true}>Choose an option</option>}
      {options.map((option, index) => <option key={index} value={index}>{optionLabel(option)}</option>)}
    </select>;
  }
  if (['radio', 'inline-radio', 'check', 'inline-check'].includes(type)) {
    const multiple = type.endsWith('check');
    return <div id={id} role="group" aria-labelledby={`${id}-label`}>
      {options.map((option, index) => <div className={`form-check${type.startsWith('inline-') ? ' form-check-inline' : ''}`} key={index}>
        <input className="form-check-input" id={`${id}-${index}`} name={name} type={multiple ? 'checkbox' : 'radio'}
          checked={multiple ? Array.isArray(value) && value.some((entry) => sameOption(entry, option)) : sameOption(value, option)}
          onChange={(event) => onChange({ [name]: multiple
            ? event.target.checked ? [...(Array.isArray(value) ? value : []), option]
              : (Array.isArray(value) ? value : []).filter((entry) => !sameOption(entry, option))
            : option })} />
        <label className="form-check-label" htmlFor={`${id}-${index}`}>{optionLabel(option)}</label>
      </div>)}
    </div>;
  }
  if (type === 'boolean') return <input className="form-check-input ms-2" id={id} type="checkbox"
    checked={value === true} onChange={(event) => onChange({ [name]: event.target.checked })} />;
  if (type === 'object') return <JsonField name={name} value={value} onChange={onChange} onError={onError} idPrefix={idPrefix} />;
  if (type === 'icon' && !icons.length) return <>
    <label htmlFor={id} className="form-label">{definition.label}</label>
    <input className="form-control" id={id} value={value ?? ''} onChange={(event) => onChange({ [name]: event.target.value })} />
    <p className="form-text">Enter an icon name, or use the Icon Picker in Controls.</p>
  </>;
  if (type === 'icon') return <IconPicker icons={icons} value={value ?? ''} label={definition.label}
    onChange={(icon) => onChange({ [name]: icon })}
    renderIcon={(icon) => <svg width="24" height="24" viewBox={`0 0 ${icon.width} 1024`} fill="currentColor">
      {icon.paths.map((path, index) => <path key={index} d={path} />)}
    </svg>} />;
  if (type === 'date') {
    const date = typeof value === 'number' ? new Date(value) : null;
    const validDate = date && Number.isFinite(date.getTime());
    const formatted = validDate ? [
      `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
      `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
    ].join('T') : '';
    return <>
      <input className="form-control" id={id} type="datetime-local" value={formatted}
        onChange={(event) => onChange({ [name]: event.target.value ? new Date(event.target.value).getTime() : '' })} />
      {value != null && !validDate && <p className="text-danger" role="alert">The current value is not a valid date timestamp.</p>}
    </>;
  }
  if (['text', 'number', 'range', 'color'].includes(type)) {
    const numeric = type === 'number' || type === 'range';
    return <>
      <input className={type === 'range' ? 'form-range' : 'form-control'} id={id}
        type={numeric ? type : 'text'} min={control.min} max={control.max} step={numeric ? control.step ?? 'any' : undefined}
        value={value ?? ''} onChange={(event) => onChange({ [name]: numeric
          ? event.target.value === '' ? '' : Number(event.target.value) : event.target.value })} />
      {type === 'range' && <p className="form-text">{value ?? 'Not set'}</p>}
      {type === 'color' && (/^#[\da-f]{6}$/i.test(value || '')
        ? <input className="form-control form-control-color mt-2" type="color" aria-label={`${definition.label || name} color picker`}
          value={value} onChange={(event) => onChange({ [name]: event.target.value })} />
        : <p className="form-text">Enter a six-digit hexadecimal color to use the color picker.</p>)}
    </>;
  }
  return <p className="form-text">Edit the {type || 'unconfigured'} control in the Controls panel.</p>;
}

/** Render nested fields and metadata-defined groups with the same Controls rules. */
function MetadataFields({ values, attributes, project, onChange, onError, prefix = '', indices = [],
  icons = [], idPrefix = 'friendly', itemLabel = 'Item', childLabel = 'Child item' }) {
  const [open, setOpen] = useState({});
  const argTypes = buildArgTypes(attributes, values, project);
  const conditionArgs = buildArgs(attributes, values);
  const entries = Object.entries(argTypes).filter(([name, config]) => name !== 'attrs' && Object.hasOwn(attributes, name) && config.control !== false &&
    includeConditionalArg(config, conditionArgs, { [PROJECT_CONDITION_GLOBAL]: true })).map(([name, config]) => {
    const definition = attributes[name];
    const value = values[name];
    const label = definition.label || name;
    const fieldName = `${prefix}${name}`;
    const type = typeof config.control === 'string' ? config.control : config.control?.type;
    const structured = type === 'object' && getAttributeFields(definition, prefix ? attributes : null);
    const heading = structured || type === 'icon' ? null : ['radio', 'inline-radio', 'check', 'inline-check', 'file'].includes(type) ? 'div' : 'label';
    const Heading = heading || 'div';
    const element = <div className="mb-3" key={name}>
      {heading && <Heading className="form-label" id={`${idPrefix}-${fieldName}-label`}
        htmlFor={heading === 'label' ? `${idPrefix}-${fieldName}` : undefined}>
        {label}{definition.required ? ' (required)' : ''}
      </Heading>}
      <MetadataControl name={fieldName} definition={definition} config={config} value={value}
        enclosingFields={prefix ? attributes : null} indices={indices} project={project}
        onChange={(patch) => onChange({ [name]: patch[fieldName] })} onError={onError}
        icons={icons} idPrefix={idPrefix} itemLabel={itemLabel} childLabel={childLabel} />
      {definition.description && !(structured && definition.type === 'array') && <p className="form-text">{definition.description}</p>}
    </div>;
    return { category: prefix ? definition.category || '' : '', element };
  });
  const groups = new Map();
  entries.forEach(({ category, element }) => {
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(element);
  });
  return <>{Array.from(groups, ([category, elements]) => category
    ? <details className="mb-3" key={category} onToggle={(event) => {
      const expanded = event.currentTarget.open;
      setOpen((current) => ({ ...current, [category]: expanded }));
    }}>
      <summary>{category}</summary>
      {open[category] === true && <div className="mt-3">{elements}</div>}
    </details> : <React.Fragment key={category}>{elements}</React.Fragment>)}</>;
}

/** Render the same metadata-driven controls for root and item attributes. */
export default function FriendlyFields(props) {
  return <MetadataFields {...props} />;
}
