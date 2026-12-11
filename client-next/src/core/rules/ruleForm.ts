import type { ParamDefinition, RuleConstraints, RuleType, StepDefinition } from '../api/rules';

// The rule dialog's state and the request body made from it. An edit starts from the rule as the repository answered
// it and sends it back whole: only what the form changed is replaced, everything else (ids, urls, parameters the form
// does not show, steps of unknown definitions, extra keys such as a compensating action) goes back as it came.

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const RULE_TYPES: RuleType[] = ['inbound', 'update', 'outbound'];
/** "All items": what the repository stores for a rule without conditions; never a row of the form. */
export const NO_CONDITION = 'no-condition';
/** Definitions never offered as a row's type (still shown for a rule that has one). */
export const HIDDEN_CONDITIONS = [NO_CONDITION, 'composite-condition'];
/** Parameters the form cannot edit sensibly; they are not shown and keep their values. */
const UNEDITABLE = ['to_many', 'template_model'];
/** Set by the repository on every rule action; never shown. */
const INTERNAL = ['actionContext'];
const FOLDER_PARAMS = ['destination-folder', 'destination', 'approve-folder', 'reject-folder'];

export interface StepRow {
  /** Local, for React and focus; not sent. */
  key: string;
  /** The definition's name; '' until chosen. */
  name: string;
  inverted: boolean;
  /** Every parameter value of the step, shown or not. */
  params: Json;
  /** The step as read, for an edit; it is sent back with the changes while the row keeps its type. */
  raw: Json | null;
}

export interface RuleForm {
  title: string;
  description: string;
  when: Record<RuleType, boolean>;
  conditions: StepRow[];
  actions: StepRow[];
  disabled: boolean;
  applyToChildren: boolean;
  runInBackground: boolean;
}

let keys = 0;
export const newRow = (): StepRow => ({ key: `row-${++keys}`, name: '', inverted: false, params: {}, raw: null });
const rowOf = (raw: unknown, nameKey: string): StepRow => {
  const r = obj(raw);
  return { key: `row-${++keys}`, name: String(r[nameKey] ?? ''), inverted: r.invertCondition === true, params: { ...obj(r.parameterValues) }, raw: r };
};

/** The form for a rule as read (`raw`), or for a new one (null): created items, one empty action. */
export function formFromDetail(raw: Json | null): RuleForm {
  if (!raw) {
    return {
      title: '', description: '', when: { inbound: true, update: false, outbound: false }, conditions: [], actions: [newRow()],
      disabled: false, applyToChildren: false, runInBackground: false,
    };
  }
  const types = list(raw.ruleType);
  const action = obj(raw.action);
  return {
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    when: { inbound: types.includes('inbound'), update: types.includes('update'), outbound: types.includes('outbound') },
    conditions: list(action.conditions).map((c) => rowOf(c, 'conditionDefinitionName')).filter((r) => r.name !== NO_CONDITION),
    actions: list(action.actions).map((a) => rowOf(a, 'actionDefinitionName')),
    disabled: raw.disabled === true,
    applyToChildren: raw.applyToChildren === true,
    runInBackground: raw.executeAsynchronously === true,
  };
}

/** A row given another type: its parameters start empty, unless it is back at the type it was read with. */
export function retype(row: StepRow, name: string, nameKey: 'conditionDefinitionName' | 'actionDefinitionName'): StepRow {
  const back = row.raw && row.raw[nameKey] === name;
  return { ...row, name, params: back ? { ...obj(row.raw!.parameterValues) } : {} };
}

/** A parameter value set (a value) or cleared (undefined, '' or null: the key goes). */
export function withParam(row: StepRow, name: string, value: unknown): StepRow {
  const params = { ...row.params };
  if (value === undefined || value === null || value === '') delete params[name];
  else params[name] = value;
  return { ...row, params };
}

function stepBody(row: StepRow, nameKey: 'conditionDefinitionName' | 'actionDefinitionName', definition: StepDefinition | undefined): Json {
  const kept = row.raw && row.raw[nameKey] === row.name ? row.raw : null;
  // A mandatory checkbox the form shows unchecked is sent as false; an optional one left alone is not sent.
  const unchecked = shownParams(definition).filter((p) => p.mandatory && paramKind(p).kind === 'boolean' && row.params[p.name] === undefined);
  const params = { ...row.params, ...Object.fromEntries(unchecked.map((p) => [p.name, false])) };
  const step: Json = { ...kept, [nameKey]: row.name, parameterValues: params };
  if (nameKey === 'conditionDefinitionName') step.invertCondition = row.inverted;
  return step;
}

/** The body to POST (raw null) or PUT (the rule as read); `createRule`/`updateRule` drop `actionContext` from it. */
export function ruleBody(form: RuleForm, raw: Json | null, definitions?: StepDefinitions): Json {
  const action = obj(raw?.action);
  const readConditions = list(action.conditions).map(obj);
  // No rows: "all items", the one that was read when there was one (it keeps its id).
  const conditions = form.conditions.length
    ? form.conditions.map((r) => stepBody(r, 'conditionDefinitionName', definitions?.conditions.get(r.name)))
    : [readConditions.find((c) => c.conditionDefinitionName === NO_CONDITION) ?? { conditionDefinitionName: NO_CONDITION, invertCondition: false, parameterValues: {} }];
  // Types the form does not know stay as they were.
  const otherTypes = list(raw?.ruleType).filter((x) => !RULE_TYPES.includes(x as RuleType));
  return {
    ...raw,
    title: form.title.trim(),
    description: form.description,
    ruleType: [...RULE_TYPES.filter((w) => form.when[w]), ...otherTypes],
    applyToChildren: form.applyToChildren,
    executeAsynchronously: form.runInBackground,
    disabled: form.disabled,
    action: {
      ...action,
      actionDefinitionName: 'composite-action',
      conditions,
      actions: form.actions.map((r) => stepBody(r, 'actionDefinitionName', definitions?.actions.get(r.name))),
    },
  };
}

/** The parameters of a definition the form shows (single-valued ones it can edit). */
export const shownParams = (definition: StepDefinition | undefined): ParamDefinition[] =>
  (definition?.params ?? []).filter((p) => !p.multiValued && !UNEDITABLE.includes(p.name) && !INTERNAL.includes(p.name));

export type ParamKind = { kind: 'choice'; constraint: string } | { kind: 'boolean' } | { kind: 'folder' } | { kind: 'category' } | { kind: 'text' };

/** How a parameter is edited: a list of values, a checkbox, a folder or category picker, or text. */
export function paramKind(p: ParamDefinition): ParamKind {
  if (p.constraint) return { kind: 'choice', constraint: p.constraint };
  // A property qname without a constraint of its own (conditions compare-*, set-property-value).
  if (p.name === 'property') return { kind: 'choice', constraint: 'ac-properties' };
  if (p.type === 'd:boolean') return { kind: 'boolean' };
  if (p.name === 'category-value') return { kind: 'category' };
  if (p.type === 'd:noderef' && FOLDER_PARAMS.includes(p.name)) return { kind: 'folder' };
  return { kind: 'text' };
}

export type RuleProblem = 'titleRequired' | 'whenRequired' | 'actionRequired' | 'typeRequired' | 'valueRequired' | 'choiceInvalid';
type StepDefinitions = { actions: Map<string, StepDefinition>; conditions: Map<string, StepDefinition> };

/** The value whose label is the text (trimmed, any case), when exactly one is; else null. */
export function matchChoice(text: string, values: { value: string; label: string }[]): string | null {
  const wanted = text.trim().toLowerCase();
  const found = values.filter((v) => v.label.trim().toLowerCase() === wanted);
  return found.length === 1 ? found[0].value : null;
}

/** Where text typed in a value list is kept until it is decided: by row, its type and the parameter. */
export const draftKey = (row: StepRow, param: string) => `${row.key}/${row.name}/${param}`;

/**
 * The form with text typed in value lists (`drafts`, by `draftKey`) decided: empty is no value, an exact label is that
 * value; anything else stays a problem at its field (`invalid`, as `<rowKey>/<param>`; its text in `drafts`). Drafts of fields no longer shown
 * (a row removed or given another type) are ignored.
 */
export function applyDrafts(form: RuleForm, drafts: Record<string, string>, definitions: StepDefinitions, constraints: RuleConstraints | undefined) {
  const invalid: string[] = [];
  const kept: Record<string, string> = {};
  const decide = (rows: StepRow[], defs: Map<string, StepDefinition>) => rows.map((row) =>
    shownParams(defs.get(row.name)).reduce((r, p) => {
      const kind = paramKind(p);
      const draft = drafts[draftKey(row, p.name)];
      const values = kind.kind === 'choice' ? constraints?.get(kind.constraint) : undefined;
      if (draft === undefined || !values?.length) return r;
      if (!draft.trim()) return withParam(r, p.name, undefined);
      const value = matchChoice(draft, values);
      if (value === null) {
        invalid.push(`${row.key}/${p.name}`);
        kept[draftKey(row, p.name)] = draft;
      }
      return value === null ? r : withParam(r, p.name, value);
    }, row));
  const decided = { ...form, conditions: decide(form.conditions, definitions.conditions), actions: decide(form.actions, definitions.actions) };
  return { form: decided, invalid, drafts: kept };
}

/** What keeps the form from being saved, by field: `title`, `when`, `actions`, `<rowKey>` (type) and `<rowKey>/<param>`. */
export function formProblems(form: RuleForm, definitions: { actions: Map<string, StepDefinition>; conditions: Map<string, StepDefinition> }): Record<string, RuleProblem> {
  const problems: Record<string, RuleProblem> = {};
  if (!form.title.trim()) problems.title = 'titleRequired';
  if (!RULE_TYPES.some((w) => form.when[w])) problems.when = 'whenRequired';
  if (form.actions.length === 0) problems.actions = 'actionRequired';
  const rows: [StepRow, Map<string, StepDefinition>][] = [
    ...form.conditions.map((r) => [r, definitions.conditions] as [StepRow, Map<string, StepDefinition>]),
    ...form.actions.map((r) => [r, definitions.actions] as [StepRow, Map<string, StepDefinition>]),
  ];
  for (const [row, defs] of rows) {
    if (!row.name) problems[row.key] = 'typeRequired';
    for (const p of shownParams(defs.get(row.name))) {
      const v = row.params[p.name];
      // A checkbox always has a value.
      if (p.mandatory && paramKind(p).kind !== 'boolean' && (v === undefined || v === null || String(v).trim() === '')) problems[`${row.key}/${p.name}`] = 'valueRequired';
    }
  }
  return problems;
}

const NODE_REF = 'workspace://SpacesStore/';
export const nodeRefOf = (id: string) => `${NODE_REF}${id}`;
/** The node id of a `workspace://SpacesStore/<id>` value; null for anything else. */
export const idOfNodeRef = (v: unknown): string | null => (typeof v === 'string' && v.startsWith(NODE_REF) && v.length > NODE_REF.length ? v.slice(NODE_REF.length) : null);
