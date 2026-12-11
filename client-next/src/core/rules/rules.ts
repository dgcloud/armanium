import type { AppNode } from '../api/nodes';
import { IGNORE_INHERITED_ASPECT, RULES_ASPECT, type RuleStep, type StepDefinition } from '../api/rules';
import { getConfig } from '../config/config';
import { idOfNodeRef, paramKind } from './ruleForm';

/** What the listing shows for a folder: rules of its own, inherited ones, or both. */
export type RuleState = 'own' | 'inherited' | 'both';

const ignoresInherited = (folder: AppNode) => folder.aspectNames.includes(IGNORE_INHERITED_ASPECT);

/**
 * The listed folder whose inherited rules stand for all its siblings (they share their parents): the first that
 * does not ignore inherited rules; none when every one does.
 */
export const inheritProbe = (folders: AppNode[]): AppNode | undefined => folders.find((f) => !ignoresInherited(f));

/** `siblingsInherit`: the probe inherits an enabled rule. Null when there is nothing to show, or rules are off in the config. */
export function ruleState(folder: AppNode, siblingsInherit: boolean, enabled = getConfig().rules.enabled): RuleState | null {
  if (!enabled) return null;
  const own = folder.aspectNames.includes(RULES_ASPECT);
  const inherits = siblingsInherit && !ignoresInherited(folder);
  return own && inherits ? 'both' : own ? 'own' : inherits ? 'inherited' : null;
}

const valueText = (v: unknown): string => (Array.isArray(v) ? v.map(valueText).join(', ') : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));

/**
 * The ids of the folders and categories the steps' parameters name (`workspace://SpacesStore/<id>`), to show by name.
 * Only parameters the definitions say are a folder or a category; an unknown definition's values stay as stored.
 */
export function stepNodeRefs(steps: RuleStep[], definitions: Map<string, StepDefinition> | undefined): { id: string; category: boolean }[] {
  return steps.flatMap((step) =>
    (definitions?.get(step.name)?.params ?? []).flatMap((p) => {
      const kind = paramKind(p).kind;
      const id = idOfNodeRef(step.params[p.name]);
      return id && (kind === 'folder' || kind === 'category') ? [{ id, category: kind === 'category' }] : [];
    }));
}

/**
 * A condition or action in words: its label, with its parameter values ("Add aspect: cm:versionable"; several as
 * "Copy (Destination folder: …; Deep copy: true)"). Unknown definitions and parameters show their names. A node
 * reference shows the name in `names` (by node id) when there is one; qnames show as stored.
 */
export function stepText(step: RuleStep, definition: StepDefinition | undefined, names: Map<string, string> = new Map()): string {
  const name = definition?.label ?? step.name;
  // `actionContext` is set by the repository on every rule action, not a parameter anyone chose.
  const params = Object.entries(step.params).filter(([k, v]) => k !== 'actionContext' && v !== null && v !== undefined && v !== '');
  const shown = (v: unknown) => names.get(idOfNodeRef(v) ?? '') ?? valueText(v);
  if (params.length === 0) return name;
  if (params.length === 1) return `${name}: ${shown(params[0][1])}`;
  const labelOf = (k: string) => definition?.params.find((p) => p.name === k)?.label ?? k;
  return `${name} (${params.map(([k, v]) => `${labelOf(k)}: ${shown(v)}`).join('; ')})`;
}
