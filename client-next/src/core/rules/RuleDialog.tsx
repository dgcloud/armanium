import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button, ComboBox, FieldError, Input, Label, ListBox, ListBoxItem, Popover, TextArea, TextField } from 'react-aria-components';
import { DestinationPicker, type DestinationTarget } from '../actions/DestinationDialog';
import { ActionDialog } from '../actions/dialogs';
import type { AppCategory } from '../api/categories';
import type { AppNode } from '../api/nodes';
import { isRulePermissionError, type ParamDefinition, type RuleConstraints, type RuleDefinitions, type RuleDetail, type RuleType, type StepDefinition } from '../api/rules';
import { CategoryTree } from '../classification/CategoryTree';
import { useCategory, useNode, useRuleConstraints, useRuleDefinitions } from '../hooks/queries';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import {
  applyDrafts, draftKey, formFromDetail, formProblems, HIDDEN_CONDITIONS, idOfNodeRef, matchChoice, newRow, nodeRefOf, paramKind, retype, ruleBody,
  RULE_TYPES, shownParams, withParam,
  type RuleForm, type RuleProblem, type StepRow,
} from './ruleForm';
import { useSaveRule } from './ruleMutations';

const PROBLEM: Record<RuleProblem, keyof Messages> = {
  titleRequired: 'rulesTitleRequired',
  whenRequired: 'rulesWhenRequired',
  actionRequired: 'rulesActionRequired',
  typeRequired: 'rulesTypeRequired',
  valueRequired: 'rulesValueRequired',
  choiceInvalid: 'rulesChoiceInvalid',
};
const WHEN_LABEL: Record<RuleType, keyof Messages> = { inbound: 'rulesWhenInbound', update: 'rulesWhenUpdate', outbound: 'rulesWhenOutbound' };

type Kind = 'conditions' | 'actions';
const NAME_KEY = { conditions: 'conditionDefinitionName', actions: 'actionDefinitionName' } as const;

/** The folder as the user knows it: a document library by its site's title, My Files by its label. */
export const useFolderName = (folder: AppNode) => useNodeLocation(folder).crumbs.at(-1)?.name ?? folder.name;

/** What a failed rule write tells the user: the repository's refusal for a user who may not, else that it failed. */
export const ruleWriteError = (error: unknown): keyof Messages => (isRulePermissionError(error) ? 'rulesNoPermission' : 'rulesWriteFailed');

/**
 * New rule (`rule` null) or Edit rule: the whole rule in one form. An edit starts from the rule as read and sends it back
 * with only the changes (see `ruleBody`). Problems show at their fields once Save was pressed, and the first gets focus;
 * a refused save keeps the dialog open with what was typed.
 */
export function RuleDialog({ folder, rule, onClose }: { folder: AppNode; rule: RuleDetail | null; onClose: () => void }) {
  const t = useT();
  const definitions = useRuleDefinitions();
  const constraints = useRuleConstraints();
  const save = useSaveRule();
  const name = useFolderName(folder);
  const title = rule ? t('rulesEditTitle', { title: rule.title }) : t('rulesNewTitle', { name });
  return (
    // While it saves, neither Cancel nor Escape closes it (ActionDialog's busy).
    <ActionDialog title={title} busy={save.isPending} onClose={onClose} wide>
      {definitions.isPending ? (
        <p className="muted" role="status">{t('loading')}</p>
      ) : definitions.isError ? (
        <>
          <p className="state-error" role="alert">{t('loadError')}</p>
          <div className="dialog-buttons"><Button className="btn" onPress={onClose}>{t('close')}</Button></div>
        </>
      ) : (
        <RuleFormView folder={folder} name={name} rule={rule} definitions={definitions.data} constraints={constraints.data} save={save} onClose={onClose} />
      )}
    </ActionDialog>
  );
}

function RuleFormView({ folder, name, rule, definitions, constraints, save, onClose }: {
  folder: AppNode;
  name: string;
  rule: RuleDetail | null;
  definitions: RuleDefinitions;
  constraints: RuleConstraints | undefined;
  save: ReturnType<typeof useSaveRule>;
  onClose: () => void;
}) {
  const t = useT();
  const notify = useNotify();
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  const [form, setForm] = useState<RuleForm>(() => formFromDetail(rule?.raw ?? null));
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  // Text typed in value lists and not yet a value (see `applyDrafts`): decided at Save, shown until then.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const problemsOf = (state: RuleForm, invalid: string[]) => ({
    ...formProblems(state, definitions),
    ...Object.fromEntries(invalid.map((key) => [key, 'choiceInvalid' as const])),
  });
  const decided = applyDrafts(form, drafts, definitions, constraints);
  const problems = submitted ? problemsOf(decided.form, decided.invalid) : {};
  const problem = (key: string) => (problems[key] ? t(PROBLEM[problems[key]]) : null);

  // After Save with problems, an added row or a removed one: the element to focus is found once it is rendered.
  useEffect(() => {
    if (!focusTarget) return;
    formRef.current?.querySelector<HTMLElement>(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  const update = (change: Partial<RuleForm>) => setForm((f) => ({ ...f, ...change }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    setForm(decided.form);
    setDrafts(decided.drafts);
    if (Object.keys(problemsOf(decided.form, decided.invalid)).length) return setFocusTarget('[data-problem]');
    setServerError(null);
    try {
      await save.mutateAsync({ folder, ruleId: rule?.id, body: ruleBody(decided.form, rule?.raw ?? null, definitions) });
      notify({ kind: 'success', text: t(rule ? 'rulesSaved' : 'rulesCreated', { title: form.title.trim() }) });
      onClose();
    } catch (error) {
      setServerError(t(ruleWriteError(error), { name }));
    }
  };

  const rowsOf = (kind: Kind) => form[kind];
  const setRows = (kind: Kind, rows: StepRow[]) => update({ [kind]: rows });
  const steps = (kind: Kind) => (
    <StepRows
      kind={kind}
      rows={rowsOf(kind)}
      definitions={kind === 'conditions' ? definitions.conditions : definitions.actions}
      constraints={constraints}
      folder={folder}
      problem={problem}
      onChange={(rows) => setRows(kind, rows)}
      onDraft={(key, text) => setDrafts(({ [key]: _, ...others }) => (text === null ? others : { ...others, [key]: text }))}
      focus={setFocusTarget}
    />
  );

  return (
    <form ref={formRef} className="dialog-form rule-form" noValidate onSubmit={(e) => void submit(e)}>
      <TextField className="field" value={form.title} onChange={(v) => update({ title: v })} isRequired isInvalid={!!problem('title')}>
        <Label>{t('rulesFieldTitle')}<span aria-hidden="true"> *</span></Label>
        <Input autoFocus data-problem={problem('title') ? '' : undefined} />
        <FieldError className="field-error">{problem('title')}</FieldError>
      </TextField>
      <TextField className="field" value={form.description} onChange={(v) => update({ description: v })}>
        <Label>{t('rulesFieldDescription')}</Label>
        <TextArea rows={2} />
      </TextField>
      <fieldset className="field field-set" aria-describedby={problem('when') ? `${id}-when-error` : undefined}>
        <legend>{t('rulesWhen')}<span aria-hidden="true"> *</span></legend>
        {RULE_TYPES.map((w, i) => (
          <label key={w} className="field-check">
            <input
              type="checkbox"
              checked={form.when[w]}
              aria-invalid={problem('when') ? true : undefined}
              data-problem={problem('when') && i === 0 ? '' : undefined}
              onChange={(e) => update({ when: { ...form.when, [w]: e.target.checked } })}
            />
            {t(WHEN_LABEL[w])}
          </label>
        ))}
        {problem('when') && <span id={`${id}-when-error`} className="field-error">{problem('when')}</span>}
      </fieldset>
      <fieldset className="field field-set rule-steps-set">
        <legend>{t('rulesIf')}</legend>
        {form.conditions.length === 0 && <p className="muted">{t('rulesAllItems')}</p>}
        {steps('conditions')}
      </fieldset>
      <fieldset className="field field-set rule-steps-set" aria-describedby={problem('actions') ? `${id}-actions-error` : undefined}>
        <legend>{t('rulesThen')}<span aria-hidden="true"> *</span></legend>
        {steps('actions')}
        {problem('actions') && <span id={`${id}-actions-error`} className="field-error">{problem('actions')}</span>}
      </fieldset>
      <fieldset className="field field-set">
        <legend>{t('rulesOptions')}</legend>
        <label className="field-check">
          <input type="checkbox" checked={form.disabled} onChange={(e) => update({ disabled: e.target.checked })} />
          {t('rulesOptionDisabled')}
        </label>
        <label className="field-check">
          <input type="checkbox" checked={form.applyToChildren} onChange={(e) => update({ applyToChildren: e.target.checked })} />
          {t('rulesSubfolders')}
        </label>
        <label className="field-check">
          <input type="checkbox" checked={form.runInBackground} onChange={(e) => update({ runInBackground: e.target.checked })} />
          {t('rulesBackground')}
        </label>
      </fieldset>
      {serverError && <p className="state-error" role="alert">{serverError}</p>}
      <div className="dialog-buttons">
        <button type="button" className="btn" aria-disabled={save.isPending || undefined} onClick={() => !save.isPending && onClose()}>{t('cancel')}</button>
        <button type="submit" className="btn btn-primary" aria-disabled={save.isPending || undefined}>
          {save.isPending ? t('propertiesSaving') : t(rule ? 'save' : 'create')}
        </button>
      </div>
    </form>
  );
}

/** The condition or action rows with Add and Remove; focus goes to an added row, or a neighbour of a removed one. */
function StepRows({ kind, rows, definitions, constraints, folder, problem, onChange, onDraft, focus }: {
  kind: Kind;
  rows: StepRow[];
  definitions: Map<string, StepDefinition>;
  constraints: RuleConstraints | undefined;
  folder: AppNode;
  problem: (key: string) => string | null;
  onChange: (rows: StepRow[]) => void;
  onDraft: (key: string, text: string | null) => void;
  focus: (selector: string) => void;
}) {
  const t = useT();
  const conditions = kind === 'conditions';
  const addSelector = `[data-add="${kind}"]`;
  const rowSelector = (key: string) => `[data-row="${key}"] select`;
  // Sorted by label; "all items" and the composite condition are never a row's choice (see HIDDEN_CONDITIONS).
  const choices = [...definitions.values()]
    .filter((d) => !conditions || !HIDDEN_CONDITIONS.includes(d.name))
    .map((d) => ({ name: d.name, label: d.label ?? d.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      {rows.map((row, i) => {
        const n = String(i + 1);
        const definition = definitions.get(row.name);
        const typeId = `rule-${row.key}-type`;
        const typeProblem = problem(row.key);
        const set = (next: StepRow) => onChange(rows.map((r) => (r.key === row.key ? next : r)));
        // The type the row has, and the one it was read with, stay choices even when the server lists neither.
        const own = [...new Set([row.name, String(row.raw?.[NAME_KEY[kind]] ?? '')])].filter((name) => name && !choices.some((c) => c.name === name));
        return (
          <div key={row.key} className="rule-row" role="group" aria-label={t(conditions ? 'rulesConditionN' : 'rulesActionN', { n })} data-row={row.key}>
            <div className="field">
              <label htmlFor={typeId}>{t(conditions ? 'rulesConditionType' : 'rulesActionType')}<span aria-hidden="true"> *</span></label>
              <select
                id={typeId}
                value={row.name}
                aria-required
                aria-invalid={typeProblem ? true : undefined}
                aria-describedby={typeProblem ? `${typeId}-error` : undefined}
                data-problem={typeProblem ? '' : undefined}
                onChange={(e) => set(retype(row, e.target.value, NAME_KEY[kind]))}
              >
                {!row.name && <option value="">{t('rulesChooseType')}</option>}
                {own.map((name) => <option key={name} value={name}>{definitions.get(name)?.label ?? name}</option>)}
                {choices.map((c) => <option key={c.name} value={c.name}>{c.label}</option>)}
              </select>
              {typeProblem && <span id={`${typeId}-error`} className="field-error">{typeProblem}</span>}
            </div>
            {conditions && (
              <label className="field-check">
                <input type="checkbox" checked={row.inverted} onChange={(e) => set({ ...row, inverted: e.target.checked })} />
                {t('rulesInvert')}
              </label>
            )}
            {shownParams(definition).map((p) => (
              <ParamField
                // Per type: a parameter of another type (with the same name) is a new field, never the old one's state.
                key={`${row.name}/${p.name}`}
                id={`rule-${row.key}-${p.name}`}
                param={p}
                value={row.params[p.name]}
                problem={problem(`${row.key}/${p.name}`)}
                constraints={constraints}
                folder={folder}
                onChange={(v) => set(withParam(row, p.name, v))}
                onDraft={(text) => onDraft(draftKey(row, p.name), text)}
              />
            ))}
            <button
              type="button"
              className="btn rule-row-remove"
              aria-label={t(conditions ? 'rulesRemoveCondition' : 'rulesRemoveAction', { n })}
              onClick={() => {
                onChange(rows.filter((r) => r.key !== row.key));
                const neighbour = rows[i + 1] ?? rows[i - 1];
                focus(neighbour ? rowSelector(neighbour.key) : addSelector);
              }}
            >
              {t('rulesRemove')}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="btn field-add"
        data-add={kind}
        onClick={() => {
          const row = newRow();
          onChange([...rows, row]);
          focus(rowSelector(row.key));
        }}
      >
        {t(conditions ? 'rulesAddCondition' : 'rulesAddAction')}
      </button>
    </>
  );
}

interface ParamProps {
  id: string;
  param: ParamDefinition;
  value: unknown;
  problem: string | null;
  constraints: RuleConstraints | undefined;
  folder: AppNode;
  onChange: (value: unknown) => void;
  onDraft: (text: string | null) => void;
}

/** One parameter, edited as its definition says (see `paramKind`); the label is the definition's, else the name. */
function ParamField({ id, param, value, problem, constraints, folder, onChange, onDraft }: ParamProps) {
  const label = param.label ?? param.name;
  const kind = paramKind(param);
  const errorId = `${id}-error`;
  const error = problem && <span id={errorId} className="field-error">{problem}</span>;
  const star = param.mandatory && <span aria-hidden="true"> *</span>;
  const aria = { 'aria-invalid': problem ? true : undefined, 'aria-describedby': problem ? errorId : undefined, 'data-problem': problem ? '' : undefined };
  if (kind.kind === 'boolean') {
    return (
      <label className="field-check">
        <input id={id} type="checkbox" checked={value === true || value === 'true'} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
    );
  }
  if (kind.kind === 'choice' && constraints?.get(kind.constraint)?.length) {
    return <ChoiceField id={id} label={label} required={param.mandatory} values={constraints.get(kind.constraint)!} value={value} problem={problem} onChange={onChange} onDraft={onDraft} />;
  }
  if (kind.kind === 'folder' || kind.kind === 'category') {
    const Picker = kind.kind === 'folder' ? FolderField : CategoryField;
    return <Picker id={id} label={label} mandatory={param.mandatory} value={value} problem={problem} folder={folder} onChange={onChange} />;
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}{star}</label>
      <input id={id} type="text" value={value === undefined || value === null ? '' : String(value)} aria-required={param.mandatory || undefined} {...aria} onChange={(e) => onChange(e.target.value)} />
      {error}
    </div>
  );
}

/** The most values listed at once: typing narrows the list (a constraint can have hundreds). */
const CHOICES_SHOWN = 50;

/**
 * A value from a constraint list: a combo box that filters by label and value as typed, showing the label. Text typed
 * and not picked stays as typed (the library would put the old value back on blur): leaving the field takes an exact
 * label as its value; anything else is reported (`onDraft`) and decided at Save.
 */
function ChoiceField({ id, label, required, values, value, problem, onChange, onDraft }: {
  id: string;
  label: string;
  required: boolean;
  values: { value: string; label: string }[];
  value: unknown;
  problem: string | null;
  onChange: (value: unknown) => void;
  onDraft: (text: string | null) => void;
}) {
  const t = useT();
  const current = typeof value === 'string' && value ? value : null;
  const labelOf = (v: string | null) => (v ? values.find((x) => x.value === v)?.label ?? v : '');
  const [input, setInput] = useState(labelOf(current));
  // The list is narrowed only by what was typed, not by the chosen value's label in the field.
  const [typed, setTyped] = useState(false);
  // The field shows the form's value: when that changes from outside (a row given another type), the text follows.
  const [shownValue, setShownValue] = useState(current);
  if (current !== shownValue) {
    setShownValue(current);
    setInput(labelOf(current));
    setTyped(false);
  }
  const [open, setOpen] = useState(false);
  const term = typed ? input.trim().toLowerCase() : '';
  const matches = term ? values.filter((v) => `${v.label} ${v.value}`.toLowerCase().includes(term)) : values;
  const shown = matches.slice(0, CHOICES_SHOWN);
  // With nothing typed the chosen value is in the list (also one the list does not have), so it shows as chosen.
  if (!term && current && !shown.some((v) => v.value === current)) shown.unshift({ value: current, label: labelOf(current) });
  const choose = (v: string | null) => {
    onChange(v ?? undefined);
    setInput(labelOf(v));
    setTyped(false);
    onDraft(null);
  };
  const hint = open && matches.length > CHOICES_SHOWN;
  const describedBy = [hint && `${id}-hint`, problem && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <ComboBox
      className="field rule-choice"
      items={shown}
      inputValue={input}
      value={current}
      isRequired={required}
      isInvalid={!!problem}
      allowsEmptyCollection
      onInputChange={(v) => {
        setInput(v);
        setTyped(true);
        onDraft(v === labelOf(current) ? null : v);
        if (!v) onChange(undefined);
      }}
      // The library also calls this with the current value to put it back (blur, scroll, Escape): not a choice.
      onChange={(key) => key !== current && choose(key === null ? null : String(key))}
      onOpenChange={(isOpen, trigger) => {
        setOpen(isOpen);
        if (isOpen && trigger === 'manual') setTyped(false);
      }}
    >
      <Label>{label}{required && <span aria-hidden="true"> *</span>}</Label>
      <div className="combo-row">
        <Input
          id={id}
          aria-describedby={describedBy}
          data-problem={problem ? '' : undefined}
          onBlur={() => {
            if (input === labelOf(current) || !input.trim()) return;
            const match = matchChoice(input, values);
            if (match !== null) choose(match);
          }}
        />
        <Button className="btn combo-button" aria-label={t('rulesShowChoices', { label })}>▾</Button>
      </div>
      {/* Only while the list is open: it is about the list, not the chosen value. */}
      {hint && <span id={`${id}-hint`} className="muted field-help">{t('rulesChoicesMore', { shown: String(CHOICES_SHOWN), total: String(matches.length) })}</span>}
      {problem && <span id={`${id}-error`} className="field-error">{problem}</span>}
      <Popover className="menu-popover combo-popover">
        <ListBox className="menu" renderEmptyState={() => <p className="muted combo-empty">{t('rulesNoChoice')}</p>}>
          {(v: { value: string; label: string }) => (
            <ListBoxItem id={v.value} textValue={v.label} className="menu-item">
              {v.label}
              {v.label !== v.value && <span className="muted combo-value"> {v.value}</span>}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}

interface PickerProps {
  id: string;
  label: string;
  mandatory: boolean;
  value: unknown;
  problem: string | null;
  folder: AppNode;
  onChange: (value: unknown) => void;
}

/** What is chosen, a button that opens the picker, and the problem; the button's name says which parameter it is for. */
function PickerFrame({ id, label, mandatory, shown, problem, onOpen }: { id: string; label: string; mandatory: boolean; shown: string; problem: string | null; onOpen: () => void }) {
  const t = useT();
  return (
    <div className="field" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="field-label">{label}{mandatory && <span aria-hidden="true"> *</span>}</span>
      <span id={`${id}-value`} className="rule-chosen">{shown}</span>
      <button
        id={id}
        type="button"
        className="btn rule-pick"
        aria-labelledby={`${id} ${id}-label`}
        aria-describedby={[`${id}-value`, problem && `${id}-error`].filter(Boolean).join(' ')}
        data-problem={problem ? '' : undefined}
        onClick={onOpen}
      >
        {t('rulesChoose')}
      </button>
      {problem && <span id={`${id}-error`} className="field-error">{problem}</span>}
    </div>
  );
}

/** A folder (`workspace://SpacesStore/<id>`), chosen with the Copy/Move destination picker; shown by its path. */
function FolderField({ id, label, mandatory, value, problem, folder, onChange }: PickerProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<DestinationTarget | null>(null);
  const chosenId = idOfNodeRef(value);
  const chosen = useNode(chosenId ?? undefined).data;
  const path = useNodeLocation(chosen).crumbs.map((c) => c.name).join(' / ');
  const shown = chosen ? path || chosen.name : chosenId ? String(value) : t('rulesNothingChosen');
  return (
    <>
      <PickerFrame id={id} label={label} mandatory={mandatory} shown={shown} problem={problem} onOpen={() => (setTarget(null), setOpen(true))} />
      {open && (
        <ActionDialog title={t('rulesChooseFolderTitle', { label })} busy={false} onClose={() => setOpen(false)} wide>
          <DestinationPicker node={folder} problem={() => null} target={target} onTarget={setTarget} />
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => setOpen(false)}>{t('cancel')}</Button>
            <Button className="btn btn-primary" isDisabled={!target} onPress={() => (target && onChange(nodeRefOf(target.node.id)), setOpen(false))}>
              {t('rulesChoose')}
            </Button>
          </div>
        </ActionDialog>
      )}
    </>
  );
}

/** A category (`workspace://SpacesStore/<id>`), chosen in the category tree; shown by its path. */
function CategoryField({ id, label, mandatory, value, problem, onChange }: PickerProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<AppCategory | null>(null);
  const chosenId = idOfNodeRef(value);
  const chosen = useCategory(chosenId).data;
  const shown = chosen ? chosen.path.join(' / ') || chosen.name : chosenId ? String(value) : t('rulesNothingChosen');
  return (
    <>
      <PickerFrame id={id} label={label} mandatory={mandatory} shown={shown} problem={problem} onOpen={() => (setPicked(null), setOpen(true))} />
      {open && (
        <ActionDialog title={t('rulesChooseCategoryTitle', { label })} busy={false} onClose={() => setOpen(false)}>
          <CategoryTree label={t('classCategories')} mode={{ kind: 'pick', linked: new Set(), chosen: picked ? [picked] : [], choose: setPicked }} />
          <p className="picker-chosen" role="status">{picked ? t('categoryChosen', { categories: picked.name }) : t('categoryNoneChosen')}</p>
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => setOpen(false)}>{t('cancel')}</Button>
            <Button className="btn btn-primary" isDisabled={!picked} onPress={() => (picked && onChange(nodeRefOf(picked.id)), setOpen(false))}>
              {t('rulesChoose')}
            </Button>
          </div>
        </ActionDialog>
      )}
    </>
  );
}
