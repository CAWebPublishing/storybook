import React, { useState } from 'react';
import { Button, Modal } from 'storybook/internal/components';
import { TrashIcon } from '@storybook/icons';

/** Whether the current local story can expose development editing actions. */
export function canDeleteStory(story, options = {}) {
  return globalThis.CONFIG_TYPE === 'DEVELOPMENT' && story?.type === 'story' &&
    story.subtype !== 'test' && !story.refId && Boolean(story.id && story.importPath) &&
    options.disableSaveFromUI !== true;
}

/** Confirm and delete the current local story through the development server. */
export default function DeleteStory({ api, disabled = false }) {
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** Delete only the story that was selected when the confirmation opened. */
  const confirm = async () => {
    if (busy || !target) return;
    setBusy(true);
    setError('');
    try {
      const current = api.getCurrentStoryData();
      if (current?.id !== target.id || current?.importPath !== target.importPath) {
        throw new Error('The selected story changed. Close this dialog and try again.');
      }
      const next = Object.values(api.getIndex()?.entries || {}).find((entry) => entry.type === 'story' && entry.id !== target.id);
      const response = await fetch('/__caweb/story', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyId: target.id, importPath: target.importPath }),
      });
      if (!(response.headers.get('content-type') || '').includes('application/json')) {
        throw new Error('Deleting stories requires the Storybook development server. Restart it after updating the tooling.');
      }
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error(result.error || `Request failed (${response.status}).`);
      setTarget(null);
      if (next && api.getCurrentStoryData()?.id === target.id) api.selectStory(next.id);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };
  return <>
    <Button ariaLabel="Delete story" tooltip="Delete story" disabled={busy || disabled} onClick={() => {
      setError('');
      setTarget(api.getCurrentStoryData());
    }}><TrashIcon /><span>Delete story</span></Button>
    <Modal ariaLabel="Delete story" width={400} open={Boolean(target)} onOpenChange={(open) => {
      if (!open && !busy) setTarget(null);
    }}>
      <Modal.Content>
        <Modal.Header>
          <Modal.Title>Delete story</Modal.Title>
          <Modal.Description>Delete {target?.name || 'this story'} from its source file? Unsaved Controls changes will be lost.</Modal.Description>
        </Modal.Header>
        <Modal.Actions>
          <Button ariaLabel={false} disabled={busy} size="medium" variant="solid" onClick={confirm}>Delete</Button>
          <Modal.Close asChild><Button ariaLabel={false} disabled={busy} size="medium">Cancel</Button></Modal.Close>
        </Modal.Actions>
      </Modal.Content>
      {error && <Modal.Error>{error}</Modal.Error>}
    </Modal>
  </>;
}
