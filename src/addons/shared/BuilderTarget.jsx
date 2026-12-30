import React from 'react';
import { useStorybookApi } from 'storybook/manager-api';
import { attributeTargetKey, normalizeAttributeTarget } from '../../utils/attributeTarget.js';

/** Keep unsupported or malformed targets from mounting a component-writing builder. */
export default function BuilderTarget({ children, project = false }) {
  const api = useStorybookApi();
  const raw = api.getCurrentStoryData()?.parameters?.caweb?.attributeTarget;
  let target;
  try {
    target = raw === undefined ? null : normalizeAttributeTarget(raw);
  } catch (error) {
    return <p role="alert">{error.message}</p>;
  }
  if (target?.scope === 'project' && !project) {
    return <p role="status">This story targets project attributes. This builder requires a component target; use Attribute Builder and Controls for project settings.</p>;
  }
  return React.cloneElement(children, { attributeTarget: target, key: target ? attributeTargetKey(target) : 'component-default' });
}
