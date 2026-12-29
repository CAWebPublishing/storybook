import { addons } from 'storybook/manager-api';
import { registerControlsPreviewPanel } from './addons/attribute-builder/controlsPreviewPanel.jsx';

addons.register('caweb/icon-controls', () => {
  registerControlsPreviewPanel();
});
