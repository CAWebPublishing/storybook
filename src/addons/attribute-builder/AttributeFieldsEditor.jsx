import React, { useEffect, useRef, useState } from 'react';
import { validateAttributeRequirements } from '../../utils/attributeRequirements.js';
import { validateAttributeFields } from '../../utils/attributeFields.js';
import { attributeToForm, createNewAttributeForm, formToPayload, getOrderedAttributeKeys } from './formModel.js';
import { CoreControlSection, OptionsAndConditionSection, ValidationSection } from './sections.jsx';
import { fieldsetStyle, inputStyle, legendStyle } from './styles.js';

const EMPTY_FIELDS = Object.freeze({});

/** Edit nested fields with the same form, controls, and validators as root attributes. */
export default function AttributeFieldsEditor({ form: parent, update: updateParent, onError, projectKeys = [] }) {
  const fields = parent.extraFields.fields ?? EMPTY_FIELDS;
  const published = useRef({ key: parent.key, fields });
  const [selected, setSelected] = useState('');
  const [form, setForm] = useState(() => createNewAttributeForm('', fields));
  const [error, setError] = useState('');
  const [nestedError, setNestedError] = useState('');
  useEffect(() => {
    if (published.current.key === parent.key && published.current.fields === fields) return;
    const key = published.current.key === parent.key && Object.hasOwn(fields, selected) ? selected : '';
    published.current = { key: parent.key, fields };
    setSelected(key);
    setForm(key ? attributeToForm(key, fields[key], fields[key].defaultValue) : createNewAttributeForm('', fields));
    setError('');
    setNestedError('');
  }, [parent.key, fields]);
  useEffect(() => {
    onError(error || nestedError);
    return () => onError('');
  }, [error, nestedError, onError]);

  /** Publish valid field edits to the parent draft for immediate canvas preview. */
  const publish = (next) => {
    try {
      const required = validateAttributeRequirements(next.key.trim(), next);
      if (required.length) throw new Error(required.join(' '));
      const { key, definition, defaultValue } = formToPayload(next);
      if (key !== selected && Object.hasOwn(fields, key)) throw new Error(`Field "${key}" already exists.`);
      const nextFields = { ...fields };
      if (selected && selected !== key) delete nextFields[selected];
      nextFields[key] = { ...definition, ...(defaultValue !== undefined && { defaultValue }) };
      const validation = validateAttributeFields({ type: parent.type, fields: nextFields });
      if (validation) throw new Error(validation);
      setError('');
      onError(nestedError);
      // Preserve raw input for our own publications; rebase external metadata changes.
      published.current = { key: parent.key, fields: nextFields };
      updateParent('extraFields', { ...parent.extraFields, fields: nextFields });
      setSelected(key);
    } catch (cause) {
      setError(cause.message);
      onError(cause.message);
    }
  };
  /** Keep incomplete input editable and preview only valid metadata. */
  const update = (name, value) => {
    const next = { ...form, [name]: value };
    setForm(next);
    publish(next);
  };
  /** Select another field without hiding incomplete edits. */
  const select = (key) => {
    if ((error || nestedError) && !window.confirm('Discard incomplete field edits?')) return;
    setSelected(key);
    setForm(key ? attributeToForm(key, fields[key], fields[key].defaultValue) : createNewAttributeForm('', fields));
    setError('');
    setNestedError('');
  };

  return <fieldset style={{ ...fieldsetStyle, gridColumn: '1 / -1' }}>
    <legend style={legendStyle}>{parent.type === 'array' ? 'Item fields' : 'Object fields'}</legend>
    <p>Field edits preview immediately when valid. Save the parent attribute to persist them.
      Removing or renaming definitions does not remove existing item values; adjust those in Controls.</p>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: '100%' }}>
      <select style={{ ...inputStyle, width: 'auto', flex: '1 1 180px', minWidth: 0 }}
        aria-label="Nested attribute field" value={selected} onChange={(event) => select(event.target.value)}>
        <option value="">+ New field</option>
        {getOrderedAttributeKeys(fields).map((key) => <option key={key} value={key}>Edit: {key}</option>)}
      </select>
      {selected && <button type="button" onClick={() => {
        const next = { ...fields };
        delete next[selected];
        published.current = { key: parent.key, fields: next };
        updateParent('extraFields', { ...parent.extraFields, fields: next });
        setSelected('');
        setForm(createNewAttributeForm('', next));
        setError('');
        setNestedError('');
      }}>Remove field</button>}
    </div>
    <CoreControlSection form={form} update={update} />
    <OptionsAndConditionSection form={form} update={update} attrKeys={Object.keys(fields)} projectKeys={projectKeys} />
    <ValidationSection form={form} update={update} />
    {form.type === 'array' && <label>
      <input type="checkbox" checked={form.extraFields.recursive === true} onChange={(event) => {
        const extraFields = { ...form.extraFields };
        if (event.target.checked) {
          delete extraFields.fields;
          extraFields.recursive = true;
        } else delete extraFields.recursive;
        update('extraFields', extraFields);
      }} /> Reuse the enclosing item fields for this array
    </label>}
    {['array', 'object'].includes(form.type) && !form.extraFields.recursive &&
      <AttributeFieldsEditor form={form} update={update} onError={setNestedError} projectKeys={projectKeys} />}
    {(error || nestedError) && <p role="alert" style={{ color: '#b42318' }}>{error || nestedError}</p>}
  </fieldset>;
}
