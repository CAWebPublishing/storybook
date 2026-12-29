import React, { useState } from 'react';

/**
 * @typedef {object} PickerIcon
 * @property {string} name Unique icon name saved by the picker.
 * @property {string} [label] Display label.
 * @property {string[]} [tags] Additional search terms.
 */

/**
 * Render a searchable, controlled icon picker without depending on an icon library.
 * @param {{icons: PickerIcon[], value?: string, onChange: (name: string) => void,
 * renderIcon: (icon: PickerIcon) => import('react').ReactNode, disabled?: boolean,
 * label?: string}} props Icon catalog, selection, and preview renderer.
 * @returns {import('react').ReactElement} Accessible icon selection UI.
 */
export default function IconPicker({ icons, value = '', onChange, renderIcon, disabled = false, label = 'Icon picker' }) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const filtered = icons.filter((icon) =>
    [icon.name, icon.label || '', ...(icon.tags || [])].some((text) => text.toLowerCase().includes(search)));
  const selected = icons.find((icon) => icon.name === value);

  return (
    <fieldset disabled={disabled} style={{ margin: 0, padding: 12, border: '1px solid #d9dee3', borderRadius: 6, minWidth: 0 }}>
      <legend>{label}</legend>
      <label style={{ display: 'grid', gap: 4 }}>
        Search icons
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0' }}>
        <span>Selected: {selected?.label || value || 'None'}</span>
        <button type="button" disabled={disabled || !value} onClick={() => onChange('')}>Clear icon</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
        {filtered.map((icon) => (
          <button key={icon.name} type="button" aria-label={icon.label || icon.name}
            aria-pressed={value === icon.name} disabled={disabled}
            onClick={() => onChange(icon.name)}
            style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: 8,
              border: value === icon.name ? '2px solid #1ea7fd' : '2px solid #d9dee3',
              borderRadius: 4, background: 'transparent', color: 'inherit', overflowWrap: 'anywhere' }}>
            <span aria-hidden="true">{renderIcon(icon)}</span>
            <span>{icon.label || icon.name}</span>
          </button>
        ))}
      </div>
      <p role="status">{filtered.length ? `${filtered.length} icons` : icons.length ? 'No matching icons.' : 'No icons available.'}</p>
    </fieldset>
  );
}
