import { describe, expect, it } from 'vitest';
import { writableRule, type ParamDefinition, type StepDefinition } from '../api/rules';
import { applyDrafts, draftKey, formFromDetail, formProblems, idOfNodeRef, matchChoice, newRow, paramKind, retype, ruleBody, shownParams, withParam } from './ruleForm';

// A rule as the repository answers it (shape of ACS Community 26.1; ids invented), with things the form never shows:
// ids and urls, a hidden parameter, a step of an unknown definition, a compensating action, an unknown rule type.
const READ = {
  id: 'r1', title: 'Old', description: 'd', ruleType: ['inbound', 'future-type'], applyToChildren: true, executeAsynchronously: false, disabled: false,
  owningNode: { nodeRef: 'workspace://SpacesStore/f1', name: 'Folder' }, url: '/api/node/workspace/SpacesStore/f1/ruleset/rules/r1',
  action: {
    id: 'ca', actionDefinitionName: 'composite-action', executeAsync: false, url: 'u-ca',
    compensatingAction: { actionDefinitionName: 'script', parameterValues: { 'script-ref': 'workspace://SpacesStore/s1' } },
    conditions: [{ id: 'c1', conditionDefinitionName: 'compare-mime-type', invertCondition: true, parameterValues: { value: 'application/pdf', property: 'cm:content' }, url: 'u-c1' }],
    actions: [
      { id: 'a1', actionDefinitionName: 'add-features', parameterValues: { 'aspect-name': 'cm:versionable', actionContext: 'rule', hidden: 'keep' }, executeAsync: false, url: 'u-a1' },
      { id: 'a2', actionDefinitionName: 'plugin-only', parameterValues: { x: 1 }, executeAsync: false, url: 'u-a2' },
    ],
  },
};

const param = (name: string, rest: Partial<ParamDefinition> = {}): ParamDefinition => ({ name, label: name, type: 'd:text', multiValued: false, mandatory: false, constraint: null, ...rest });
const defs = {
  conditions: new Map<string, StepDefinition>([['compare-mime-type', { name: 'compare-mime-type', label: 'Mimetype', params: [param('property'), param('value', { mandatory: true, constraint: 'ac-mimetypes' })] }]]),
  actions: new Map<string, StepDefinition>([
    ['add-features', { name: 'add-features', label: 'Add aspect', params: [param('aspect-name', { mandatory: true, constraint: 'ac-aspects' })] }],
    ['copy', { name: 'copy', label: 'Copy', params: [param('destination-folder', { type: 'd:noderef', mandatory: true }), param('deep-copy', { type: 'd:boolean', mandatory: true })] }],
  ]),
};

describe('ruleBody for an edit', () => {
  it('unchanged, the rule goes back exactly as read', () => {
    expect(ruleBody(formFromDetail(READ), READ)).toEqual(READ);
  });

  it('changes only what the form changed; hidden values, unknown steps and extra keys stay', () => {
    const form = formFromDetail(READ);
    form.title = '  New  ';
    form.when.update = true;
    form.disabled = true;
    form.conditions[0] = { ...form.conditions[0], inverted: false };
    form.actions[0] = withParam(form.actions[0], 'aspect-name', 'cm:dublincore');
    // As sent: without the actionContext the repository adds on read (and refuses back).
    const body = writableRule(ruleBody(form, READ)) as typeof READ;
    expect(body).toEqual({
      ...READ, title: 'New', ruleType: ['inbound', 'update', 'future-type'], disabled: true,
      action: {
        ...READ.action,
        conditions: [{ ...READ.action.conditions[0], invertCondition: false }],
        actions: [{ ...READ.action.actions[0], parameterValues: { 'aspect-name': 'cm:dublincore', hidden: 'keep' } }, READ.action.actions[1]],
      },
    });
  });

  it('a row given another type is a new step without the old id or values; back at its type it is the read one again', () => {
    const form = formFromDetail(READ);
    form.actions[0] = withParam(retype(form.actions[0], 'copy', 'actionDefinitionName'), 'deep-copy', true);
    const step = (ruleBody(form, READ).action as { actions: unknown[] }).actions[0];
    expect(step).toEqual({ actionDefinitionName: 'copy', parameterValues: { 'deep-copy': true } });
    form.actions[0] = retype(form.actions[0], 'add-features', 'actionDefinitionName');
    expect((ruleBody(form, READ).action as { actions: unknown[] }).actions[0]).toEqual(READ.action.actions[0]);
  });

  it('a cleared value is left out; removed rows are gone; no condition rows send the read "all items" with its id', () => {
    const withAll = { ...READ, action: { ...READ.action, conditions: [{ id: 'c0', conditionDefinitionName: 'no-condition', invertCondition: false, url: 'u' }] } };
    const form = formFromDetail(withAll);
    expect(form.conditions).toEqual([]);
    form.actions = [withParam(form.actions[0], 'hidden', '')];
    const action = writableRule(ruleBody(form, withAll)).action as { conditions: unknown[]; actions: { parameterValues: unknown }[] };
    expect(action.conditions).toEqual(withAll.action.conditions);
    expect(action.actions).toHaveLength(1);
    expect(action.actions[0].parameterValues).toEqual({ 'aspect-name': 'cm:versionable' });
  });
});

describe('ruleBody for a new rule', () => {
  it('sends the shape the repository creates from; no conditions is "no-condition"', () => {
    const form = formFromDetail(null);
    form.title = 'T';
    form.actions = [withParam({ ...newRow(), name: 'add-features' }, 'aspect-name', 'cm:versionable')];
    expect(ruleBody(form, null)).toEqual({
      title: 'T', description: '', ruleType: ['inbound'], applyToChildren: false, executeAsynchronously: false, disabled: false,
      action: {
        actionDefinitionName: 'composite-action',
        conditions: [{ conditionDefinitionName: 'no-condition', invertCondition: false, parameterValues: {} }],
        actions: [{ actionDefinitionName: 'add-features', parameterValues: { 'aspect-name': 'cm:versionable' } }],
      },
    });
  });

  it('an inverted condition row is sent with invertCondition', () => {
    const form = formFromDetail(null);
    form.conditions = [withParam({ ...newRow(), name: 'compare-mime-type', inverted: true }, 'value', 'application/pdf')];
    expect((ruleBody(form, null).action as { conditions: unknown[] }).conditions).toEqual([
      { conditionDefinitionName: 'compare-mime-type', invertCondition: true, parameterValues: { value: 'application/pdf' } },
    ]);
  });
});

describe('formProblems', () => {
  it('title, when, at least one action, each row\'s type and its mandatory shown values', () => {
    const form = formFromDetail(null);
    form.when.inbound = false;
    const empty = form.actions[0];
    expect(formProblems(form, defs)).toEqual({ title: 'titleRequired', when: 'whenRequired', [empty.key]: 'typeRequired' });
    form.actions = [];
    expect(formProblems(form, defs).actions).toBe('actionRequired');
    const copy = { ...newRow(), name: 'copy' };
    form.actions = [copy];
    // A checkbox always has a value: only the folder is missing.
    expect(Object.entries(formProblems(form, defs)).filter(([k]) => k.startsWith(copy.key))).toEqual([[`${copy.key}/destination-folder`, 'valueRequired']]);
  });

  it('a rule as read with an unknown step has no problems', () => {
    expect(formProblems(formFromDetail(READ), defs)).toEqual({});
  });
});

describe('parameters', () => {
  it('shows single-valued parameters the form can edit', () => {
    const mail: StepDefinition = { name: 'mail', label: 'Mail', params: [param('to'), param('to_many', { multiValued: true }), param('template_model', { type: 'd:any' }), param('cc', { multiValued: true })] };
    expect(shownParams(mail).map((p) => p.name)).toEqual(['to']);
    expect(shownParams(undefined)).toEqual([]);
  });

  it('picks the editor from the constraint, `property`, the type and the name', () => {
    expect(paramKind(param('aspect-name', { constraint: 'ac-aspects' }))).toEqual({ kind: 'choice', constraint: 'ac-aspects' });
    expect(paramKind(param('property', { type: 'd:qname' }))).toEqual({ kind: 'choice', constraint: 'ac-properties' });
    expect(paramKind(param('deep-copy', { type: 'd:boolean' }))).toEqual({ kind: 'boolean' });
    expect(paramKind(param('destination-folder', { type: 'd:noderef' }))).toEqual({ kind: 'folder' });
    expect(paramKind(param('category-value', { type: 'd:noderef' }))).toEqual({ kind: 'category' });
    expect(paramKind(param('script-ref', { type: 'd:noderef', constraint: 'ac-scripts' }))).toEqual({ kind: 'choice', constraint: 'ac-scripts' });
    expect(paramKind(param('category-aspect', { type: 'd:qname' }))).toEqual({ kind: 'text' });
  });

  it('reads node refs', () => {
    expect(idOfNodeRef('workspace://SpacesStore/abc')).toBe('abc');
    expect(idOfNodeRef('workspace://SpacesStore/')).toBeNull();
    expect(idOfNodeRef('cm:x')).toBeNull();
  });
});

describe('mandatory checkboxes', () => {
  it('a mandatory boolean the form shows is sent as false when untouched; an optional one is not sent; a stored value stays', () => {
    const copy: StepDefinition = { name: 'copy', label: 'Copy', params: [param('deep-copy', { type: 'd:boolean', mandatory: true }), param('overwrite', { type: 'd:boolean' })] };
    const definitions = { conditions: new Map<string, StepDefinition>(), actions: new Map([['copy', copy]]) };
    const form = formFromDetail(null);
    form.actions = [{ ...newRow(), name: 'copy' }];
    const sent = (f: typeof form) => (ruleBody(f, null, definitions).action as { actions: { parameterValues: unknown }[] }).actions[0].parameterValues;
    expect(sent(form)).toEqual({ 'deep-copy': false });
    form.actions = [withParam(withParam(form.actions[0], 'deep-copy', true), 'overwrite', false)];
    expect(sent(form)).toEqual({ 'deep-copy': true, overwrite: false });
    // Without definitions nothing is added.
    expect((ruleBody({ ...form, actions: [{ ...newRow(), name: 'copy' }] }, null).action as { actions: { parameterValues: unknown }[] }).actions[0].parameterValues).toEqual({});
  });
});

describe('typed text in value lists', () => {
  const values = [{ value: 'cm:titled', label: 'Titled' }, { value: 'cm:versionable', label: 'Versionable' }, { value: 'x:a', label: 'Twin' }, { value: 'x:b', label: 'twin' }];
  it('matches exactly one label, trimmed and in any case', () => {
    expect(matchChoice(' titled ', values)).toBe('cm:titled');
    expect(matchChoice('Title', values)).toBeNull();
    expect(matchChoice('cm:titled', values)).toBeNull();
    expect(matchChoice('TWIN', values)).toBeNull();
  });

  it('decides drafts: a label is its value, empty clears, anything else is a problem and keeps its text; stale drafts are ignored', () => {
    const constraints = new Map([['ac-aspects', values]]);
    const form = formFromDetail(null);
    const [a, b, c] = [{ ...newRow(), name: 'add-features', params: { 'aspect-name': 'cm:versionable' } }, { ...newRow(), name: 'add-features', params: { 'aspect-name': 'cm:versionable' } }, { ...newRow(), name: 'add-features', params: { 'aspect-name': 'cm:versionable' } }];
    form.actions = [a, b, c];
    const drafts = {
      [draftKey(a, 'aspect-name')]: 'TITLED', [draftKey(b, 'aspect-name')]: '  ', [draftKey(c, 'aspect-name')]: 'zzz',
      // A row since given another type.
      [`${a.key}/copy/aspect-name`]: 'zzz',
    };
    const decided = applyDrafts(form, drafts, defs, constraints);
    expect(decided.form.actions.map((r) => r.params['aspect-name'])).toEqual(['cm:titled', undefined, 'cm:versionable']);
    expect(decided.invalid).toEqual([`${c.key}/aspect-name`]);
    expect(decided.drafts).toEqual({ [draftKey(c, 'aspect-name')]: 'zzz' });
  });
});
