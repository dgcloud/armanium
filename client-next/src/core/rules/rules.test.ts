import { describe, expect, it } from 'vitest';
import type { AppNode } from '../api/nodes';
import { inheritProbe, ruleState, stepNodeRefs, stepText } from './rules';

const folder = (id: string, aspectNames: string[] = []) => ({ id, aspectNames }) as AppNode;

describe('inheritProbe', () => {
  it('is the first listed folder that does not ignore inherited rules; none when all do or there are none', () => {
    const ignoring = folder('a', ['rule:ignoreInheritedRules']);
    expect(inheritProbe([ignoring, folder('b', ['rule:rules']), folder('c')])?.id).toBe('b');
    expect(inheritProbe([ignoring])).toBeUndefined();
    expect(inheritProbe([])).toBeUndefined();
  });
});

describe('ruleState', () => {
  const own = folder('own', ['rule:rules']);
  const ignoring = folder('ign', ['rule:ignoreInheritedRules']);
  const both = folder('both', ['rule:rules', 'rule:ignoreInheritedRules']);

  it('own rules come from the aspect, inherited ones from the siblings\' answer unless the folder ignores them', () => {
    expect([own, ignoring, both, folder('plain')].map((f) => ruleState(f, true, true))).toEqual(['both', null, 'own', 'inherited']);
    expect([own, ignoring, both, folder('plain')].map((f) => ruleState(f, false, true))).toEqual(['own', null, 'own', null]);
  });

  it('shows nothing with rules off in the config', () => {
    expect(ruleState(own, true, false)).toBeNull();
  });
});

describe('stepText', () => {
  const p = (name: string, label: string) => ({ name, label, type: 'd:text', multiValued: false, mandatory: false, constraint: null });
  const addAspect = { name: 'add-features', label: 'Add aspect', params: [p('aspect-name', 'Aspect')] };
  const copy = { name: 'copy', label: 'Copy', params: [p('destination-folder', 'Destination folder'), p('deep-copy', 'Deep copy')] };

  it('one parameter: the label and the value; the repository\'s actionContext is left out', () => {
    expect(stepText({ name: 'add-features', inverted: false, params: { 'aspect-name': 'cm:versionable', actionContext: 'rule' } }, addAspect))
      .toBe('Add aspect: cm:versionable');
  });

  it('several parameters by their labels; none: the label alone', () => {
    expect(stepText({ name: 'copy', inverted: false, params: { 'destination-folder': 'workspace://SpacesStore/x', 'deep-copy': false } }, copy))
      .toBe('Copy (Destination folder: workspace://SpacesStore/x; Deep copy: false)');
    expect(stepText({ name: 'no-condition', inverted: false, params: {} }, { name: 'no-condition', label: 'All Items', params: [] })).toBe('All Items');
  });

  it('falls back to names for an unknown definition or parameter, and to the name for a null label', () => {
    expect(stepText({ name: 'custom', inverted: false, params: { a: ['x', 'y'], b: 2 } }, undefined)).toBe('custom (a: x, y; b: 2)');
    expect(stepText({ name: 'plugin', inverted: false, params: {} }, { name: 'plugin', label: null, params: [] })).toBe('plugin');
  });

  it('shows a folder or category by the name found for it, else as stored', () => {
    const move = { name: 'move', label: 'Move', params: [{ ...p('destination-folder', 'Destination folder'), type: 'd:noderef' }] };
    const step = { name: 'move', inverted: false, params: { 'destination-folder': 'workspace://SpacesStore/f9' } };
    expect(stepText(step, move, new Map([['f9', 'Archive']]))).toBe('Move: Archive');
    expect(stepText(step, move)).toBe('Move: workspace://SpacesStore/f9');
    const categorize = { name: 'link-category', label: 'Categorize', params: [{ ...p('category-value', 'Category'), type: 'd:noderef' }, p('category-aspect', 'Aspect')] };
    const steps = [step, { name: 'link-category', inverted: false, params: { 'category-value': 'workspace://SpacesStore/c1', 'category-aspect': 'cm:generalclassifiable' } }, { name: 'unknown', inverted: false, params: { x: 'workspace://SpacesStore/u' } }];
    expect(stepNodeRefs(steps, new Map([['move', move], ['link-category', categorize]]))).toEqual([{ id: 'f9', category: false }, { id: 'c1', category: true }]);
  });
});
