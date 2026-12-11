import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { Link } from 'react-router-dom';
import { ActionDialog } from '../actions/dialogs';
import { refreshNode, useChangeAspects } from '../actions/mutations';
import type { AppNode } from '../api/nodes';
import { IGNORE_INHERITED_ASPECT, type RuleDetail, type RuleStep, type RuleSummary, type StepDefinition } from '../api/rules';
import { queryKeys, useNodeNames, useRuleDefinitions, useRuleDetail, useRuleSet } from '../hooks/queries';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import { RuleDialog, ruleWriteError, useFolderName } from './RuleDialog';
import { useDeleteRule, useSaveRule } from './ruleMutations';
import { stepNodeRefs, stepText } from './rules';

const WHEN: Record<string, keyof Messages> = { inbound: 'rulesWhenInbound', update: 'rulesWhenUpdate', outbound: 'rulesWhenOutbound' };

/**
 * The Rules tab of a folder: whether it inherits rules, its own rules (or those of the folder it is linked to) and the
 * inherited ones; a folder has few rules, so there is no paging. With `updatePermissions` on the folder (what the
 * repository asks to save a rule) its own rules can be added, edited, switched off and on, and deleted; linked and
 * inherited ones stay read only.
 */
export function RulesTab({ node }: { node: AppNode }) {
  const t = useT();
  const set = useRuleSet(node.id);
  const ownId = useId();
  const inheritedId = useId();
  const ownHeading = useRef<HTMLHeadingElement>(null);
  const [creating, setCreating] = useState(false);
  if (set.isPending) return <p className="muted" role="status">{t('loading')}</p>;
  if (set.isError) return <p className="state-error" role="alert">{t('loadError')}</p>;
  const { rules, inherited, linkedTo } = set.data;
  const ignores = node.aspectNames.includes(IGNORE_INHERITED_ASPECT);
  const mayChange = node.allowableOperations.includes('updatePermissions') && !linkedTo;
  return (
    <div className="rules-tab">
      <InheritSwitch node={node} ignores={ignores} />
      {linkedTo && (
        <p>
          {t('rulesLinkedTo')} <Link to={`/browse/${linkedTo}`}>{rules[0]?.owner.name || t('rulesLinkedFolder')}</Link>
        </p>
      )}
      <section className="prop-group" aria-labelledby={ownId}>
        <h4 id={ownId} ref={ownHeading} tabIndex={-1}>{t(linkedTo ? 'rulesLinked' : 'rulesOwn')}</h4>
        {rules.length === 0 ? (
          <p className="muted">{t('rulesNone')}</p>
        ) : (
          <ul className="rule-list" aria-labelledby={ownId}>
            {rules.map((r) => (
              // The rule is gone after a delete: focus goes to the section's heading.
              <RuleItem key={r.id} rule={r} folder={mayChange && r.owner.id === node.id ? node : undefined} onDeleted={() => ownHeading.current?.focus()} />
            ))}
          </ul>
        )}
        {mayChange && (
          <div className="quick-actions">
            <button type="button" className="btn" onClick={() => setCreating(true)}>{t('rulesNew')}</button>
          </div>
        )}
      </section>
      {!ignores && (
        <section className="prop-group" aria-labelledby={inheritedId}>
          <h4 id={inheritedId}>{t('rulesInherited')}</h4>
          {inherited.length === 0 ? (
            <p className="muted">{t('rulesInheritedNone')}</p>
          ) : (
            <ul className="rule-list" aria-labelledby={inheritedId}>{inherited.map((r) => <RuleItem key={`${r.owner.id}/${r.id}`} rule={r} from />)}</ul>
          )}
        </section>
      )}
      {creating && <RuleDialog folder={node} rule={null} onClose={() => setCreating(false)} />}
    </div>
  );
}

/** Edit, Disable or Enable, and Delete of one of the folder's own rules; offered once its detail (the whole rule) is read. */
function RuleActions({ folder, rule, onDeleted }: { folder: AppNode; rule: RuleDetail; onDeleted: () => void }) {
  const t = useT();
  const notify = useNotify();
  const save = useSaveRule();
  const remove = useDeleteRule();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const name = useFolderName(folder);
  const busy = save.isPending || remove.isPending;
  const failed = (error: unknown) => notify({ kind: 'error', text: t(ruleWriteError(error), { name }) });
  const toggle = async () => {
    if (busy) return; // not disabled: that would drop keyboard focus
    try {
      // The whole rule as read, with only `disabled` changed.
      await save.mutateAsync({ folder, ruleId: rule.id, body: { ...rule.raw, disabled: !rule.disabled } });
      notify({ kind: 'success', text: t(rule.disabled ? 'rulesEnabledDone' : 'rulesDisabledDone', { title: rule.title }) });
    } catch (error) {
      failed(error);
    }
  };
  const confirmDelete = async () => {
    if (busy) return;
    try {
      await remove.mutateAsync({ folder, ruleId: rule.id });
      setDeleting(false);
      notify({ kind: 'success', text: t('rulesDeleted', { title: rule.title }) });
      // After the dialog has put focus back on Delete, which is about to go.
      requestAnimationFrame(onDeleted);
    } catch (error) {
      setDeleting(false);
      failed(error);
    }
  };
  return (
    <div className="rule-actions">
      <button type="button" className="btn" aria-label={t('rulesEditLabel', { title: rule.title })} aria-disabled={busy || undefined} onClick={() => !busy && setEditing(true)}>
        {t('rulesEdit')}
      </button>
      <button
        type="button"
        className="btn"
        aria-label={t(rule.disabled ? 'rulesEnableLabel' : 'rulesDisableLabel', { title: rule.title })}
        aria-disabled={busy || undefined}
        onClick={() => void toggle()}
      >
        {t(rule.disabled ? 'rulesEnable' : 'rulesDisable')}
      </button>
      <button type="button" className="btn" aria-label={t('rulesDeleteLabel', { title: rule.title })} aria-disabled={busy || undefined} onClick={() => !busy && setDeleting(true)}>
        {t('actionDelete')}
      </button>
      {editing && <RuleDialog folder={folder} rule={rule} onClose={() => setEditing(false)} />}
      {deleting && (
        <ActionDialog title={t('rulesDeleteTitle', { title: rule.title })} busy={remove.isPending} onClose={() => setDeleting(false)} alert>
          <p>{t('rulesDeleteText', { name })}</p>
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => setDeleting(false)} isDisabled={remove.isPending} autoFocus>{t('cancel')}</Button>
            <Button className="btn btn-danger" onPress={() => void confirmDelete()}>{t('actionDelete')}</Button>
          </div>
        </ActionDialog>
      )}
    </div>
  );
}

/** "Inherit rules from parent folders": the aspect `rule:ignoreInheritedRules` absent; a switch with `update` on the folder. */
function InheritSwitch({ node, ignores }: { node: AppNode; ignores: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const notify = useNotify();
  const change = useChangeAspects();
  const busy = change.isPending;
  if (!node.allowableOperations.includes('update')) return <p>{t(ignores ? 'rulesNotInherits' : 'rulesInherits')}</p>;
  const inherits = busy ? !!change.variables?.remove.includes(IGNORE_INHERITED_ASPECT) : !ignores;
  const toggle = (on: boolean) => {
    if (busy) return; // not disabled: that would drop keyboard focus
    change.mutate(
      { node, add: on ? [] : [IGNORE_INHERITED_ASPECT], remove: on ? [IGNORE_INHERITED_ASPECT] : [] },
      {
        // What this folder and everything below it inherits has changed, and so has the listing's indicator.
        onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.rules() }),
        onError: () => {
          notify({ kind: 'error', text: t('rulesInheritFailed', { name: node.name }) });
          void refreshNode(qc, node);
        },
      },
    );
  };
  return (
    <div className="perm-head">
      <label className="field-check">
        <input type="checkbox" role="switch" checked={inherits} aria-disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        {t('rulesInherit')}
      </label>
      <span className="muted" role="status">{busy ? t('permSaving') : ''}</span>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function Steps({ steps, definitions }: { steps: RuleStep[]; definitions: Map<string, StepDefinition> | undefined }) {
  const t = useT();
  const names = useNodeNames(stepNodeRefs(steps, definitions));
  return (
    <ul className="rule-steps">
      {steps.map((s, i) => {
        const text = stepText(s, definitions?.get(s.name), names);
        return <li key={i}>{s.inverted ? t('rulesNot', { condition: text }) : text}</li>;
      })}
    </ul>
  );
}

/**
 * One rule; `from`: an inherited one, with a link to the folder it is set on. Conditions and actions come from its detail.
 * `folder`: the rule is the folder's own and the user may change it.
 */
function RuleItem({ rule, from = false, folder, onDeleted }: { rule: RuleSummary; from?: boolean; folder?: AppNode; onDeleted?: () => void }) {
  const t = useT();
  const detail = useRuleDetail(rule.owner.id, rule.id);
  const definitions = useRuleDefinitions().data;
  const yesNo = (v: boolean) => t(v ? 'formYes' : 'formNo');
  return (
    <li className="rule">
      <div className="rule-head">
        <span className="rule-title">{rule.title}</span>
        {rule.disabled && <span className="rule-disabled">{t('rulesDisabled')}</span>}
      </div>
      {rule.description && <p className="rule-description">{rule.description}</p>}
      <dl className="detail-list">
        <Fact label={t('rulesWhen')}>{rule.ruleType.map((w) => (WHEN[w] ? t(WHEN[w]) : w)).join('; ')}</Fact>
        {from && (
          <Fact label={t('rulesFrom')}><Link to={`/browse/${rule.owner.id}`}>{rule.owner.name}</Link></Fact>
        )}
        {detail.data && (
          <>
            <Fact label={t('rulesIf')}><Steps steps={detail.data.conditions} definitions={definitions?.conditions} /></Fact>
            <Fact label={t('rulesThen')}><Steps steps={detail.data.actions} definitions={definitions?.actions} /></Fact>
            <Fact label={t('rulesSubfolders')}>{yesNo(detail.data.applyToChildren)}</Fact>
            <Fact label={t('rulesBackground')}>{yesNo(detail.data.runInBackground)}</Fact>
          </>
        )}
      </dl>
      {detail.isError && <p className="muted">{t('rulesDetailError')}</p>}
      {folder && detail.data && <RuleActions folder={folder} rule={detail.data} onDeleted={onDeleted ?? (() => {})} />}
    </li>
  );
}
