import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { ActionDialog } from '../actions/dialogs';
import { writeError } from '../actions/errors';
import { refreshNode, useSaveProperties } from '../actions/mutations';
import { can } from '../actions/permissions';
import { errorSummary, httpStatus } from '../api/client';
import { getNode, type AppNode } from '../api/nodes';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime, formatDay, formatNumber } from '../format';
import { queryKeys, useFormModel } from '../hooks/queries';
import { useLanguage, useT, type Translate } from '../i18n';
import type { Language } from '../i18n/languages';
import { Markdown } from '../markdown/Markdown';
import { useNotify } from '../notifications';
import { getFormsConfig } from './formsConfig';
import { setLeaveGuard } from './leaveGuard';
import {
  changedValues, isChanged, rawValue, refusedField, resolveForm, toDay, toFormValue, validateValue,
  type FieldProblem, type FormField, type FormGroup, type FormValue,
} from './resolve';

/** A raw value as text for reading: dates without time zone shifts, list labels, Yes/No. */
function display(field: FormField, raw: unknown, language: Language, t: Translate): string {
  const one = (v: unknown): string => {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'object') {
      const o = v as { displayName?: string; id?: string };
      return o.displayName ?? o.id ?? JSON.stringify(v);
    }
    if (field.input === 'checkbox') return t(v === true || v === 'true' ? 'formYes' : 'formNo');
    if (field.input === 'date') return formatDay(toDay(String(v)), language);
    if (field.input === 'datetime') return formatDateTime(String(v), language);
    if ((field.input === 'integer' || field.input === 'number') && typeof v === 'number') return formatNumber(v, language);
    if (field.input === 'select') return field.options.find((o) => o.value === String(v))?.label ?? String(v);
    return String(v);
  };
  return (Array.isArray(raw) ? raw : [raw]).map(one).filter(Boolean).join(', ');
}

const problemText = (p: FieldProblem, t: Translate) => ('text' in p ? p.text : t(p.key, p.vars));

/** A form value as the user typed it, to copy. */
const typed = (v: FormValue, t: Translate) => (typeof v === 'boolean' ? t(v ? 'formYes' : 'formNo') : Array.isArray(v) ? v.filter((x) => x.trim() !== '').join(', ') : v);

/** cm:description is markdown: shown rendered, edited as plain text with a hint. */
const isDescription = (field: FormField) => field.name === 'cm:description';

/** The Properties tab: the node's facts, then its property groups; Edit turns the groups into a form. */
export function PropertiesTab({ node, facts }: { node: AppNode; facts: ReactNode }) {
  const t = useT();
  const { language } = useLanguage();
  const userId = useAuth().user?.id ?? null;
  const model = useFormModel(node);
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const factsId = useId();
  const groups = useMemo(
    () => (model.data ? resolveForm(node, model.data, getFormsConfig(), language) : []),
    [node, model.data, language],
  );
  const mayEdit = can(node, 'update', userId) && groups.some((g) => g.fields.some((f) => !f.readOnly));

  // After the form is gone, focus goes back to where editing started.
  const returnFocus = useRef(false);
  useEffect(() => {
    if (editing || !returnFocus.current) return;
    returnFocus.current = false;
    editButton.current?.focus();
  }, [editing]);
  // After discarding to go elsewhere (another item, the language, signing out) focus stays where the user went.
  const leave = (focusEdit = true) => {
    returnFocus.current = focusEdit;
    setEditing(false);
  };

  return (
    <>
      {mayEdit && !editing && (
        <div className="quick-actions">
          <button ref={editButton} type="button" className="btn" onClick={() => setEditing(true)}>{t('propertiesEdit')}</button>
        </div>
      )}
      <section className="prop-group" aria-labelledby={factsId}>
        <h4 id={factsId}>{t('propertiesFacts')}</h4>
        {facts}
      </section>
      {/* A model (re)loading for a refetched node keeps the one shown: an open form keeps its values. */}
      {!model.data ? (
        model.isError ? <p className="state-error" role="alert">{t('propertiesLoadError')}</p> : <p className="muted" role="status">{t('loading')}</p>
      ) : editing ? (
        <PropertiesForm
          node={node}
          groups={groups}
          fieldsOf={(n) => resolveForm(n, model.data!, getFormsConfig(), language).flatMap((g) => g.fields)}
          onDone={leave}
        />
      ) : (
        groups.map((g) => <ViewGroup key={g.id} node={node} group={g} />)
      )}
    </>
  );
}

function ViewGroup({ node, group }: { node: AppNode; group: FormGroup }) {
  const t = useT();
  const { language } = useLanguage();
  const id = useId();
  return (
    <section className="prop-group" aria-labelledby={id}>
      <h4 id={id}>{group.label}</h4>
      <dl className="detail-list">
        {group.fields.map((f) => (
          <Fragment key={f.name}>
            <dt>{f.label}</dt>
            <dd>{isDescription(f) && node.description ? <Markdown text={node.description} /> : display(f, rawValue(node, f.name), language, t) || '–'}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

const LOCKED_TEXT = { forbidden: 'errorForbidden', notFound: 'errorNotFound' } as const;

function PropertiesForm({ node, groups, fieldsOf, onDone }: {
  node: AppNode;
  groups: FormGroup[];
  /** The fields the form would have for another state of the node (read again before saving). */
  fieldsOf: (node: AppNode) => FormField[];
  onDone: (focusEdit?: boolean) => void;
}) {
  const t = useT();
  const userId = useAuth().user?.id ?? null;
  // Locked or no longer permitted since editing started: the values stay to copy, but cannot be saved.
  const mayWrite = can(node, 'update', userId);
  const notify = useNotify();
  const qc = useQueryClient();
  const save = useSaveProperties();
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  // Only the fields the user changed: a refetched node shows through everywhere else.
  const [draft, setDraft] = useState<Record<string, FormValue>>({});
  const [problems, setProblems] = useState<Record<string, FieldProblem>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [focusInvalid, setFocusInvalid] = useState(0);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  // The field of each edited value as it was then: its label stays when someone else removes its aspect.
  const [edited, setEdited] = useState<Record<string, FormField>>({});
  const fields = groups.flatMap((g) => g.fields);
  const valueOf = (f: FormField) => (f.name in draft ? draft[f.name] : toFormValue(f, rawValue(node, f.name)));
  const change = changedValues(fields, node, draft);
  // Changed values of fields the node no longer has: listed to copy, never sent (that would add the aspect back).
  const removed = Object.values(edited).filter((f) => !fields.some((x) => x.name === f.name) && isChanged(f, node, draft));
  const dirty = change !== null || removed.length > 0;

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, []);
  useEffect(() => {
    if (focusInvalid) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusInvalid]);

  // Leaving with unsaved changes asks first (one question for any number of attempts).
  const [answer, setAnswer] = useState<((ok: boolean) => void) | null>(null);
  const asking = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    if (!dirty) return;
    setLeaveGuard(() => (asking.current ??= new Promise<boolean>((resolve) => {
      setAnswer(() => (ok: boolean) => {
        asking.current = null;
        setAnswer(null);
        resolve(ok);
        if (ok) onDone(false);
      });
    })));
    return () => setLeaveGuard(null);
  }, [dirty]);

  const update = (f: FormField, value: FormValue) => {
    setEdited((e) => ({ ...e, [f.name]: f }));
    setDraft((d) => ({ ...d, [f.name]: value }));
    setProblems(({ [f.name]: _gone, ...rest }) => rest);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const found: Record<string, FieldProblem> = {};
    for (const f of fields) {
      const problem = validateValue(f, valueOf(f), isChanged(f, node, draft));
      if (problem) found[f.name] = problem;
    }
    setProblems(found);
    setAlert(null);
    if (Object.keys(found).length) return setFocusInvalid((n) => n + 1);
    if (!mayWrite) return;
    // Only removed values left: the form stays with them until Cancel.
    if (!change) return removed.length ? undefined : onDone();
    busy.current = true;
    setSaving(true);
    let sent = false;
    try {
      // Read again first: a value of an aspect someone removed meanwhile would add the aspect back. The
      // form then shows the node as read, with the values of fields it no longer has listed (`removed`).
      const fresh = await getNode(node.id);
      qc.setQueryData(queryKeys.node(fresh.id), fresh);
      const now = fieldsOf(fresh);
      const gone = Object.values(edited).filter((f) => !now.some((x) => x.name === f.name) && isChanged(f, fresh, draft));
      const freshChange = changedValues(now, fresh, draft);
      if (!freshChange) return gone.length ? undefined : onDone();
      sent = true;
      await save.mutateAsync({ node: fresh, change: freshChange });
      setLeaveGuard(null);
      const name = freshChange.name ?? fresh.name;
      notify({
        kind: 'success',
        text: gone.length ? t('propertiesSavedExcept', { name, labels: gone.map((f) => f.label).join(', ') }) : t('propertiesSaved', { name }),
      });
      onDone();
    } catch (error) {
      const status = httpStatus(error);
      // The read before saving failed (not as gone or forbidden): nothing was sent.
      if (!sent && status !== 403 && status !== 404) return setAlert(t('propertiesNotSaved'));
      // No answer, or one from a proxy or a failing server: the change may have been made.
      if (status === undefined || status >= 500) {
        setAlert(t('propertiesLost'));
        void refreshNode(qc, node);
        return;
      }
      const kind = writeError(error);
      if (kind === 'duplicate') {
        setProblems({ 'cm:name': { key: 'nameDuplicate', vars: { name: change.name ?? '' } } });
        return setFocusInvalid((n) => n + 1);
      }
      if (kind === 'locked' || kind === 'forbidden' || kind === 'notFound') {
        setAlert(t(kind === 'locked' ? 'propertiesLocked' : LOCKED_TEXT[kind], { name: node.name }));
        void refreshNode(qc, node);
        return;
      }
      // 422 (a constraint) or 400 (a value of the wrong type): the summary is not for users.
      const field = refusedField(fields, errorSummary(error));
      if (field?.name === 'cm:name') {
        setProblems({ 'cm:name': { key: 'nameRejected' } });
        return setFocusInvalid((n) => n + 1);
      }
      setAlert(field ? t('propertiesRefusedField', { label: field.label }) : t('propertiesRefused'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const hasRequired = fields.some((f) => f.mandatory && !f.readOnly);
  return (
    <form ref={form} className="prop-form" aria-label={t('propertiesForm', { name: node.name })} onSubmit={(e) => void submit(e)} noValidate>
      {hasRequired && <p className="muted field-help">{t('propertiesRequiredNote')}</p>}
      {groups.map((g, i) => (
        <fieldset key={g.id} className="prop-group">
          <legend>{g.label}</legend>
          {g.fields.map((f) => (
            <FieldEditor
              key={f.name}
              id={`${formId}-${i}-${f.name.replace(/\W/g, '-')}`}
              node={node}
              field={f}
              value={valueOf(f)}
              problem={problems[f.name]}
              onChange={(v) => update(f, v)}
            />
          ))}
        </fieldset>
      ))}
      {removed.length > 0 && (
        <div className="state-error" role="alert">
          <p>{t('propertiesRemoved', { name: node.name })}</p>
          <dl className="detail-list">
            {removed.map((f) => (
              <Fragment key={f.name}>
                <dt>{f.label}</dt>
                <dd>{typed(draft[f.name], t)}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
      )}
      {alert && <p className="state-error" role="alert">{alert}</p>}
      <div className="dialog-buttons">
        <button type="button" className="btn" onClick={() => onDone()}>{t('cancel')}</button>
        {mayWrite && (
          <button type="submit" className="btn btn-primary" aria-disabled={saving || undefined}>
            {saving ? t('propertiesSaving') : t('save')}
          </button>
        )}
      </div>
      {answer && (
        <ActionDialog title={t('unsavedTitle')} busy={false} onClose={() => answer(false)} alert>
          <p>{t('unsavedText', { name: node.name })}</p>
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => answer(false)} autoFocus>{t('unsavedKeep')}</Button>
            <Button className="btn btn-danger" onPress={() => answer(true)}>{t('unsavedDiscard')}</Button>
          </div>
        </ActionDialog>
      )}
    </form>
  );
}

interface EditorProps {
  id: string;
  node: AppNode;
  field: FormField;
  value: FormValue;
  problem?: FieldProblem;
  onChange: (value: FormValue) => void;
}

function FieldEditor({ id, node, field, value, problem, onChange }: EditorProps) {
  const t = useT();
  const { language } = useLanguage();
  const descId = `${id}-desc`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [field.description && descId, isDescription(field) && hintId, problem && errorId].filter(Boolean).join(' ') || undefined;
  const aria = { 'aria-describedby': describedBy, 'aria-invalid': problem ? true : undefined, 'aria-required': field.mandatory || undefined };
  // The language version is part of the label, so it is read out with the field.
  const label = (
    <>
      {field.label}
      {field.multilingual && <span className="field-lang"> ({t('formLanguageVersion')})</span>}
      {field.mandatory && !field.readOnly && <span aria-hidden="true"> *</span>}
    </>
  );
  const help = (
    <>
      {field.description && <span id={descId} className="muted field-help">{field.description}</span>}
      {isDescription(field) && <span id={hintId} className="muted field-help">{t('markdownHint')}</span>}
      {problem && <span id={errorId} className="field-error">{problemText(problem, t)}</span>}
    </>
  );

  if (field.readOnly) {
    return (
      <div className="field">
        <span className="field-label">{label} <span className="muted">({t('formReadOnly')})</span></span>
        <span>{display(field, rawValue(node, field.name), language, t) || '–'}</span>
      </div>
    );
  }

  if (field.input === 'checkbox' && !field.multiple) {
    return (
      <div className="field">
        <label className="field-check">
          <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} {...aria} />
          {label}
        </label>
        {help}
      </div>
    );
  }

  if (field.multiple) {
    const items = value as string[];
    const legendId = `${id}-legend`;
    if (field.input === 'select') {
      const values = [...field.options.map((o) => o.value), ...items.filter((v) => !field.options.some((o) => o.value === v))];
      return (
        <fieldset className="field field-set" aria-describedby={describedBy}>
          <legend id={legendId}>{label}</legend>
          {values.map((v, n) => (
            <label key={v} className="field-check">
              <input
                id={n === 0 ? id : undefined}
                type="checkbox"
                checked={items.includes(v)}
                onChange={(e) => onChange(e.target.checked ? [...items, v] : items.filter((x) => x !== v))}
                {...aria}
              />
              {field.options.find((o) => o.value === v)?.label ?? v}
            </label>
          ))}
          {help}
        </fieldset>
      );
    }
    return <ListEditor id={id} field={field} items={items} label={label} help={help} aria={aria} describedBy={describedBy} onChange={onChange} />;
  }

  const text = value as string;
  const common = { id, value: text, ...aria };
  let control: ReactNode;
  if (field.input === 'textarea') control = <textarea rows={3} {...common} onChange={(e) => onChange(e.target.value)} />;
  else if (field.input === 'select') {
    const known = text === '' || field.options.some((o) => o.value === text);
    control = (
      <select {...common} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('formNoValue')}</option>
        {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        {!known && <option value={text}>{text}</option>}
      </select>
    );
  } else control = <input type={INPUT_TYPE[field.input]} inputMode={INPUT_MODE[field.input]} {...common} onChange={(e) => onChange(e.target.value)} />;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {control}
      {help}
    </div>
  );
}

const INPUT_TYPE: Partial<Record<FormField['input'], string>> = { date: 'date', datetime: 'datetime-local' };
const INPUT_MODE: Partial<Record<FormField['input'], 'numeric' | 'decimal'>> = { integer: 'numeric', number: 'decimal' };

/** The values of a multi-valued property: one input each, with Remove, and Add value. */
function ListEditor({ id, field, items, label, help, aria, describedBy, onChange }: {
  id: string;
  field: FormField;
  items: string[];
  label: ReactNode;
  help: ReactNode;
  aria: Record<string, unknown>;
  describedBy?: string;
  onChange: (value: FormValue) => void;
}) {
  const t = useT();
  const list = useRef<HTMLFieldSetElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const [focusItem, setFocusItem] = useState<number | null>(null);
  useEffect(() => {
    if (focusItem === null) return;
    const inputs = list.current?.querySelectorAll<HTMLInputElement>('input');
    (inputs?.[focusItem] ?? add.current)?.focus();
    setFocusItem(null);
  }, [focusItem]);
  return (
    <fieldset ref={list} className="field field-set" aria-describedby={describedBy}>
      <legend>{label}</legend>
      {items.map((v, n) => (
        <div key={n} className="field-item">
          <input
            id={n === 0 ? id : undefined}
            type={INPUT_TYPE[field.input] ?? 'text'}
            inputMode={INPUT_MODE[field.input]}
            value={v}
            aria-label={t('formValueLabel', { label: field.label, n: String(n + 1) })}
            onChange={(e) => onChange(items.map((x, i) => (i === n ? e.target.value : x)))}
            {...aria}
          />
          <button
            type="button"
            className="btn"
            aria-label={t('formRemoveValueLabel', { label: field.label, n: String(n + 1) })}
            onClick={() => {
              onChange(items.filter((_, i) => i !== n));
              setFocusItem(n < items.length - 1 ? n : n - 1);
            }}
          >
            {t('formRemoveValue')}
          </button>
        </div>
      ))}
      <button
        ref={add}
        type="button"
        className="btn field-add"
        aria-label={t('formAddValueLabel', { label: field.label })}
        onClick={() => {
          onChange([...items, '']);
          setFocusItem(items.length);
        }}
      >
        {t('formAddValue')}
      </button>
      {help}
    </fieldset>
  );
}
