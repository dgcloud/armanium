import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Button, FieldError, Form, Input, Label, Text, TextArea, TextField, Tooltip, TooltipTrigger } from 'react-aria-components';
import { useNavigate } from 'react-router-dom';
import { ActionDialog, DialogButtons } from '../actions/dialogs';
import { createSite, getDocumentLibraryId, SITE_DESCRIPTION_MAX, SITE_TITLE_MAX, type AppSite, type Visibility } from '../api/sites';
import { useAuth } from '../auth/AuthContext';
import { PlusIcon } from '../browse/icons';
import { DEFAULT_CREATE_GROUP, getConfig } from '../config/config';
import { queryKeys, useIsInGroup } from '../hooks/queries';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import { createSiteError, shortNameProblem, suggestShortName, type ShortNameProblem } from './siteRules';
import { VisibilityField } from './VisibilityField';

const PROBLEM_TEXT: Record<ShortNameProblem, keyof Messages> = {
  required: 'siteShortNameRequired',
  characters: 'siteShortNameCharacters',
  long: 'siteShortNameLong',
};

/**
 * Whether the user is offered "Create site", although the repository lets anyone create one. The configured group
 * decides (null: nobody); a repository administrator always may. The default group is the administrators' own: the
 * user's `isAdmin` stands for it and nothing is requested; another group is looked up in the user's own groups.
 */
export function useMayCreateSite(): boolean {
  const isAdmin = useAuth().user?.isAdmin ?? false;
  const group = getConfig().sites.createGroup;
  const inGroup = useIsInGroup(group, !!group && !isAdmin && group !== DEFAULT_CREATE_GROUP);
  return !!group && (isAdmin || inGroup);
}

/** The plus next to the Sites heading; react-aria puts focus back on it when the dialog closes. */
export function CreateSiteButton() {
  const t = useT();
  const may = useMayCreateSite();
  const [open, setOpen] = useState(false);
  if (!may) return null;
  return (
    <>
      <TooltipTrigger delay={600}>
        <Button className="icon-btn" aria-label={t('siteCreate')} onPress={() => setOpen(true)}><PlusIcon /></Button>
        <Tooltip className="tooltip" offset={4}>{t('siteCreate')}</Tooltip>
      </TooltipTrigger>
      {open && <CreateSiteDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function CreateSiteDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const notify = useNotify();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [shortName, setShortName] = useState('');
  // The short name follows the title until the user writes in it.
  const [ownName, setOwnName] = useState(false);
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PRIVATE');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const shortNameInput = useRef<HTMLInputElement>(null);
  // Both are multilingual: the UI language's version is written.
  const version = ` (${t('formLanguageVersion')})`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (started.current) return;
    started.current = true;
    setBusy(true);
    setAlert(null);
    try {
      const site: AppSite = await createSite({ id: shortName, title: title.trim(), description: description.trim(), visibility });
      // The creator's favourite: the repository may take a moment to list it, so it is pinned here at once.
      qc.setQueryData<AppSite[]>(queryKeys.pinnedSites(), (old) => old && [...old.filter((s) => s.id !== site.id), site]);
      void qc.invalidateQueries({ queryKey: queryKeys.sites(), predicate: (q) => q.queryKey[1] !== 'pinned' });
      // Straight to the library, and before the notice: a notice shown before a navigation, or in a redirect chain, is closed by it.
      const library = await qc.fetchQuery({ queryKey: queryKeys.documentLibrary(site.id), queryFn: () => getDocumentLibraryId(site.id), staleTime: Infinity })
        .catch(() => null);
      navigate(library ? `/browse/${library}` : `/site/${site.id}`);
      notify({ kind: 'success', text: t('siteCreated', { site: site.title }) });
      onClose();
    } catch (error) {
      started.current = false;
      setBusy(false);
      const kind = createSiteError(error);
      if (kind === 'taken' || kind === 'refusedName') {
        setErrors({ shortName: t(kind === 'taken' ? 'siteShortNameTaken' : 'siteShortNameRefused') });
        shortNameInput.current?.focus();
      } else {
        if (kind === 'lost') void qc.invalidateQueries({ queryKey: queryKeys.sites() });
        setAlert(t(kind === 'lost' ? 'siteCreateLost' : 'siteCreateFailed'));
      }
    }
  };

  return (
    <ActionDialog title={t('siteCreate')} busy={busy} onClose={onClose}>
      <Form className="dialog-form" onSubmit={(e) => void submit(e)} validationErrors={errors}>
        <TextField
          name="title"
          className="field"
          isRequired
          maxLength={SITE_TITLE_MAX}
          value={title}
          onChange={(v) => {
            setTitle(v);
            if (!ownName) {
              setShortName(suggestShortName(v));
              setErrors({});
            }
          }}
          validate={(v) => (v.trim() ? null : t('siteTitleRequired'))}
        >
          <Label>{t('fieldName')}<span className="field-lang">{version}</span></Label>
          <Input autoFocus />
          <FieldError className="field-error" />
        </TextField>
        <TextField
          name="shortName"
          className="field"
          isRequired
          value={shortName}
          onChange={(v) => {
            setShortName(v);
            setOwnName(v !== '');
            setErrors({});
          }}
          validate={(v) => {
            const problem = shortNameProblem(v);
            return problem ? t(PROBLEM_TEXT[problem]) : null;
          }}
        >
          <Label>{t('siteFieldShortName')}</Label>
          <Input ref={shortNameInput} autoCapitalize="none" spellCheck={false} />
          <Text slot="description" className="muted field-help">{t('siteShortNameHelp')}</Text>
          <FieldError className="field-error" />
        </TextField>
        <TextField name="description" className="field" maxLength={SITE_DESCRIPTION_MAX} value={description} onChange={setDescription}>
          <Label>{t('fieldDescription')}<span className="field-lang">{version}</span></Label>
          <TextArea rows={4} />
          <Text slot="description" className="muted field-help">{t('markdownHint')}</Text>
        </TextField>
        <VisibilityField value={visibility} onChange={setVisibility} />
        {alert && <p className="state-error" role="alert">{alert}</p>}
        <DialogButtons submit={t('create')} onCancel={onClose} />
      </Form>
    </ActionDialog>
  );
}
