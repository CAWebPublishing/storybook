import React from 'react';
import IconPicker from './IconPicker.jsx';

/**
 * Render the embedded selection.json catalog without requiring its font CSS.
 * @param {{icons?: Array<{name: string, paths: string[], width: number, tags?: string[]}>, value?: string, onChange: (name: string) => void, label?: string, disabled?: boolean}} props Picker settings.
 * @returns {import('react').ReactElement} Configuration error or visual picker.
 */
export default function SelectionIconPicker({ icons, ...props }) {
  if (!Array.isArray(icons)) return <p role="alert">
    Icon picker: Set caweb.iconSelection in storybook.config.js to a local selection.json file path.
  </p>;
  return <IconPicker {...props} icons={icons} renderIcon={(icon) => (
    <svg width="32" height="32" viewBox={`0 0 ${icon.width} 1024`} fill="currentColor" focusable="false">
      {icon.paths.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )} />;
}
