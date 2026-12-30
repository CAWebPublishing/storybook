import React, { useState } from 'react';
import { PureArgsTable as ArgsTable } from '@storybook/addon-docs/blocks';
import { includeConditionalArg } from 'storybook/internal/csf';
import { useArgs, useArgTypes, useGlobals, useParameter, useStorybookApi } from 'storybook/manager-api';
import { keyframes, styled } from 'storybook/theming/emotion';
import { Bar, Button, Form, Modal } from 'storybook/internal/components';
import { AddIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, UndoIcon } from '@storybook/icons';
import SelectionIconPicker from '../../components/SelectionIconPicker.jsx';
import { applyPriorityOrder } from '../../utils/buildArgTypes.js';
import DeleteStory, { canDeleteStory } from './DeleteStory.jsx';

const CategoryButton = styled('button')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: '100%',
  padding: '10px 15px',
  border: 0,
  borderBottom: `1px solid ${theme.appBorderColor}`,
  background: theme.background.app,
  color: theme.color.mediumdark,
  fontFamily: theme.typography.fonts.base,
  fontSize: theme.typography.size.s1 - 1,
  fontWeight: theme.typography.weight.bold,
  lineHeight: '20px',
  letterSpacing: '0.35em',
  textTransform: 'uppercase',
  textAlign: 'start',
  cursor: 'pointer',
  '&:hover': { background: theme.background.hoverable },
  '&:focus-visible': { outline: `2px solid ${theme.color.secondary}`, outlineOffset: -2 },
}));

const SubcategoryButton = styled(CategoryButton)(({ theme }) => ({
  color: theme.color.defaultText,
  fontSize: theme.typography.size.s2 - 1,
  letterSpacing: 'normal',
  textTransform: 'none',
}));

const NativeControls = styled('div')(({ showHeader }) => ({
  ...(!showHeader && { '& .docblock-argstable-head': { display: 'none' } }),
}));

const ControlsPanel = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  overflow: 'hidden',
  background: theme.background.content,
}));

const ControlsContent = styled('div')({
  flex: '1 1 auto',
  minHeight: 0,
  overflow: 'auto',
});

const slideIn = keyframes({
  from: { transform: 'translateY(40px)' },
  to: { transform: 'translateY(0)' },
});

const highlight = keyframes({
  from: { background: 'var(--highlight-bg-color)' },
  to: {},
});

const ActionsContainer = styled('div')({
  containerType: 'size',
  position: 'relative',
  width: '100%',
  height: 41,
  flexShrink: 0,
  overflow: 'hidden',
  zIndex: 1,
});

const ActionsBar = styled(Bar)(({ theme }) => ({
  '--highlight-bg-color': theme.base === 'dark' ? '#153B5B' : '#E0F0FF',
  paddingInline: 4,
  animation: `${slideIn} 300ms, ${highlight} 2s`,
  borderTop: `1px solid ${theme.appBorderColor}`,
  background: theme.background.bar,
  fontSize: theme.typography.size.s2,
  '@container (max-width: 799px)': {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
}));

const StoryActions = styled('div')(({ theme }) => ({
  display: 'flex',
  flex: '1 0 0',
  alignItems: 'center',
  gap: 2,
  color: theme.textMutedColor,
  fontSize: theme.typography.size.s2,
}));

const StoryInfo = styled('div')({
  display: 'flex',
  flex: '99 0 auto',
  alignItems: 'center',
  marginInlineStart: 7,
  marginInlineEnd: 10,
  gap: 6,
});

const ActionLabel = styled('div')({
  '@container (max-width: 799px)': {
    lineHeight: 0,
    textIndent: '-9999px',
    '&::after': {
      content: 'attr(data-short-label)',
      display: 'block',
      lineHeight: 'initial',
      textIndent: 0,
    },
  },
});

const StoryNameInput = styled(Form.Input)(({ theme }) => ({
  '::placeholder': { color: theme.color.mediumdark },
  '&:invalid:not(:placeholder-shown)': { boxShadow: `${theme.color.negative} 0 0 0 1px inset` },
}));

/** Keep consecutive native controls together without moving icons out of priority order. */
function controlBlocks(entries) {
  const blocks = [];
  for (const entry of entries) {
    const control = entry[1].control;
    const icon = (typeof control === 'string' ? control : control?.type) === 'icon';
    if (icon || !blocks.length || blocks.at(-1).icon) blocks.push({ icon, entries: [] });
    blocks.at(-1).entries.push(entry);
  }
  return blocks;
}

/** Order visible Controls fields while retaining their configured categories. */
export function iconControlGroups(rows, args, globals, options = {}) {
  /** Match a native Controls include/exclude filter. */
  const matches = (filter, key) => filter instanceof RegExp ? new RegExp(filter.source, filter.flags.replace(/[gy]/g, '')).test(key) : filter.includes(key);
  const entries = Object.entries(applyPriorityOrder(rows).argTypes).filter(([key, row]) =>
    !row.table?.disable && (!options.include || matches(options.include, key)) &&
    (!options.exclude || !matches(options.exclude, key)) &&
    includeConditionalArg(row, args, globals));
  const groups = [];
  for (const [key, row] of entries) {
    const category = row.table?.category || '';
    const subcategory = row.table?.subcategory || '';
    let group = groups.at(-1);
    if (!group || group.category !== category || group.subcategory !== subcategory) {
      group = { category, subcategory, entries: [] };
      groups.push(group);
    }
    group.entries.push([key, row]);
  }
  return groups;
}

/**
 * Render visual icon rows and native ArgsTable controls in the same ordered panel.
 * @param {{saveStory: () => Promise<unknown>, createStory?: (name: string) => Promise<unknown>}} props Native Controls actions.
 * @returns {import('react').ReactElement} Icon-aware Controls table.
 */
export default function IconControls({ saveStory, createStory }) {
  const [args, updateArgs, resetArgs, initialArgs] = useArgs();
  const rows = useArgTypes();
  const [globals] = useGlobals();
  const options = useParameter('controls', {});
  const icons = globalThis.__CAWEB_STORYBOOK_OPTIONS__?.iconCatalog;
  const api = useStorybookApi();
  const story = api.getCurrentStoryData();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const groups = iconControlGroups(rows, args, globals, options);
  /** Toggle a category or subcategory without changing other sections. */
  const toggleSection = (key) => setCollapsed((current) => ({ ...current, [key]: !current[key] }));
  /** Render a themed, keyboard-accessible category disclosure. */
  const sectionHeading = (label, key, subsection = false) => {
    const expanded = !collapsed[key];
    const Button = subsection ? SubcategoryButton : CategoryButton;
    const Chevron = expanded ? ChevronDownIcon : ChevronRightIcon;
    const Heading = subsection ? 'h4' : 'h3';
    return <Heading style={{ margin: 0 }}>
      <Button type="button" aria-expanded={expanded}
        aria-label={`${expanded ? 'Hide' : 'Show'} ${label} items`} onClick={() => toggleSection(key)}>
        <Chevron aria-hidden="true" width={12} height={12} style={{ flexShrink: 0, letterSpacing: 'normal' }} />
        {label}
      </Button>
    </Heading>;
  };
  const changed = Boolean(args && initialArgs) && JSON.stringify(args) !== JSON.stringify(initialArgs);
  const showActions = changed && Object.values(rows).some((row) => row?.control) &&
    globalThis.CONFIG_TYPE === 'DEVELOPMENT' && story?.type === 'story' &&
    story.subtype !== 'test' && options.disableSaveFromUI !== true;
  /** Run a native story action and show its failure without swallowing it. */
  const runAction = async (action) => {
    setBusy(true);
    setError('');
    try { await action(); return true; }
    catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  };
  /** Normalize the new story's export name as the native Controls dialog does. */
  const changeStoryName = (event) => {
    const value = event.target.value.replace(/^[^a-z]/i, '').replace(/[^a-z0-9-_ ]/gi, '')
      .replaceAll(/([-_ ]+[a-z0-9])/gi, (match) => match.toUpperCase().replace(/[-_ ]/g, ''));
    setName(value.charAt(0).toUpperCase() + value.slice(1));
  };
  /** Create the story from the dialog, retaining the form and error on failure. */
  const submitStory = async (event) => {
    event.preventDefault();
    if (busy || !name || !createStory) return;
    const exportName = name.replace(/^[^a-z]/i, '').replaceAll(/[^a-z0-9]/gi, '');
    if (await runAction(() => createStory(exportName))) setCreating(false);
  };
  const headedCategories = new Set();
  return (
    <ControlsPanel>
      <ControlsContent>
        {groups.map((group, index) => {
          const categoryKey = JSON.stringify([group.category]);
          const subcategoryKey = JSON.stringify([group.category, group.subcategory]);
          const categoryVisible = !group.category || !collapsed[categoryKey];
          return <section key={`${subcategoryKey}-${index}`}>
            {group.category && groups[index - 1]?.category !== group.category &&
              sectionHeading(group.category.replace(/\u200B/g, ''), categoryKey)}
            {categoryVisible && group.subcategory && sectionHeading(group.subcategory, subcategoryKey, true)}
            {categoryVisible && (!group.subcategory || !collapsed[subcategoryKey]) && controlBlocks(group.entries).map((block) => {
              const [key, row] = block.entries[0];
              if (block.icon) return (
                <div key={key} style={{ padding: 10, borderBottom: '1px solid #d9dee3' }}>
                  <SelectionIconPicker label={row.name || key} icons={icons}
                    value={args[key] ?? ''} onChange={(value) => updateArgs({ [key]: value })}
                    disabled={row.control?.disable || busy} />
                  {row.description && <p>{row.description}</p>}
                  <Button variant="ghost" padding="small" disabled={busy}
                    onClick={() => resetArgs([key])}>Reset {row.name || key}</Button>
                </div>
              );
              const nativeRows = Object.fromEntries(block.entries.map(([field, definition]) => {
                const control = typeof definition.control === 'object' && definition.control?.type === 'color' &&
                  options.presetColors && !definition.control.presetColors
                  ? { ...definition.control, presetColors: options.presetColors } : definition.control;
                return [field, { ...definition, control,
                  table: { ...definition.table, category: undefined, subcategory: undefined } }];
              }));
              const showHeader = !headedCategories.has(group.category);
              headedCategories.add(group.category);
              return <NativeControls key={key} showHeader={showHeader}>
                <ArgsTable rows={nativeRows} args={args} globals={globals} updateArgs={updateArgs} resetArgs={resetArgs}
                  compact={!options.expanded} inAddonPanel sort="none" />
              </NativeControls>;
            })}
          </section>;
        })}
        {!groups.length && <p>No controls available.</p>}
      </ControlsContent>
      {error && !creating && <p role="alert" style={{ flexShrink: 0, margin: 8 }}>{error}</p>}
      {(showActions || canDeleteStory(story, options)) && <ActionsContainer>
        <ActionsBar innerStyle={{ flexDirection: 'row-reverse', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <StoryActions>
            {showActions && <>
            <Button ariaLabel={busy ? 'Saving changes to story' : 'Save changes to story'}
              tooltip={busy ? 'Saving changes to story' : 'Save changes to story'} disabled={busy}
              onClick={() => runAction(saveStory)}><CheckIcon />
              <ActionLabel data-short-label="Save">Update story</ActionLabel>
            </Button>
            {createStory && <Button ariaLabel="Create new story with these settings"
              tooltip="Create new story with these settings" disabled={busy}
              onClick={() => { setName(''); setError(''); setCreating(true); }}><AddIcon />
              <ActionLabel data-short-label="New">Create new story</ActionLabel>
            </Button>}
            <Button ariaLabel="Reset changes" disabled={busy}
              onClick={() => resetArgs()}><UndoIcon /><span>Reset</span></Button>
            </>}
            {canDeleteStory(story, options) && <DeleteStory api={api} disabled={busy} />}
          </StoryActions>
          {showActions && <StoryInfo><ActionLabel data-short-label="Unsaved changes">
            You modified this story. Do you want to save your changes?
          </ActionLabel></StoryInfo>}
        </ActionsBar>
      </ActionsContainer>}
      {createStory && <Modal ariaLabel="Create new story" width={350} open={creating}
        onOpenChange={(open) => { if (!busy) setCreating(open); }}>
        <Form onSubmit={submitStory} id="create-new-story-form">
          <Modal.Content>
            <Modal.Header>
              <Modal.Title>Create new story</Modal.Title>
              <Modal.Description>This will add a new story to your existing stories file.</Modal.Description>
            </Modal.Header>
            <StoryNameInput autoFocus onChange={changeStoryName} placeholder="Story export name"
              readOnly={busy} value={name} />
            <Modal.Actions>
              <Button ariaLabel={false} disabled={busy || !name} size="medium" type="submit" variant="solid">Create</Button>
              <Modal.Close asChild><Button ariaLabel={false} disabled={busy} size="medium" type="reset">Cancel</Button></Modal.Close>
            </Modal.Actions>
          </Modal.Content>
        </Form>
        {error && <Modal.Error>{error}</Modal.Error>}
      </Modal>}
    </ControlsPanel>
  );
}
