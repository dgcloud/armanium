import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, FieldError, Form, Input, Label, Text, TextArea, TextField } from 'react-aria-components';
import { ActionDialog, DialogButtons } from '../actions/dialogs';
import { httpStatus } from '../api/client';
import { SITE_DESCRIPTION_MAX, SITE_TITLE_MAX, updateSite, type AppSite, type Visibility } from '../api/sites';
import { useAuth } from '../auth/AuthContext';
import { PenIcon } from '../browse/icons';
import { queryKeys } from '../hooks/queries';
import { useT } from '../i18n';
import { useNotify } from '../notifications';
import { VisibilityField } from './VisibilityField';

/**
 * Whether the user may edit the site's title and description: its manager, or a repository
 * administrator. The repository lets other members change it too (ACS 26.1), so this is the only gate.
 */
export function useMayEditSite(site: AppSite | null): boolean {
  const isAdmin = useAuth().user?.isAdmin ?? false;
  return !!site && (site.role === 'SiteManager' || isAdmin);
}

/** The pen next to the site's name; react-aria puts focus back on it when the dialog closes. */
export function EditSiteButton({ site }: { site: AppSite }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="icon-btn" aria-label={t('siteEdit')} onPress={() => setOpen(true)}><PenIcon /></Button>
      {open && <SiteInfoDialog site={site} onClose={() => setOpen(false)} />}
    </>
  );
}

function SiteInfoDialog({ site, onClose }: { site: AppSite; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const notify = useNotify();
  const [title, setTitle] = useState(site.title);
  const [description, setDescription] = useState(site.description);
  // A moderated site is neither: the visibility is sent only once the user picks one.
  const moderated = site.visibility === 'MODERATED';
  const [visibility, setVisibility] = useState<Visibility | null>(moderated ? null : (site.visibility as Visibility));
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Both are multilingual: the UI language's version is read and written.
  const version = ` (${t('formLanguageVersion')})`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Only what changed is sent, so what someone else changed meanwhile is not written back.
    const changes = {
      ...(title.trim() !== site.title && { title: title.trim() }),
      ...(description !== site.description && { description }),
      ...(visibility && visibility !== site.visibility && { visibility }),
    };
    if (Object.keys(changes).length === 0) return onClose();
    setBusy(true);
    setAlert(null);
    try {
      const saved = await updateSite(site.id, changes);
      qc.setQueryData(queryKeys.site(site.id), saved);
      // The nav list, pinned sites, landing lists and header show the new title too.
      void qc.invalidateQueries({ queryKey: queryKeys.sites() });
      notify({ kind: 'success', text: t('siteSaved', { site: saved.title }) });
      onClose();
    } catch (error) {
      const status = httpStatus(error);
      // No answer, or one from a proxy or a failing server: the change may have been made.
      if (status === undefined || status >= 500) {
        void qc.invalidateQueries({ queryKey: queryKeys.sites() });
        setAlert(t('siteLost'));
      } else setAlert(t(status === 403 ? 'siteForbidden' : 'siteRefused'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ActionDialog title={t('siteEdit')} busy={busy} onClose={onClose}>
      <Form className="dialog-form" onSubmit={(e) => void submit(e)}>
        <TextField
          name="title"
          className="field"
          isRequired
          maxLength={SITE_TITLE_MAX}
          value={title}
          onChange={setTitle}
          validate={(v) => (v.trim() ? null : t('siteTitleRequired'))}
        >
          <Label>{t('fieldName')}<span className="field-lang">{version}</span></Label>
          <Input autoFocus />
          <FieldError className="field-error" />
        </TextField>
        <TextField name="description" className="field" maxLength={SITE_DESCRIPTION_MAX} value={description} onChange={setDescription}>
          <Label>{t('fieldDescription')}<span className="field-lang">{version}</span></Label>
          <TextArea rows={5} />
          <Text slot="description" className="muted field-help">{t('markdownHint')}</Text>
        </TextField>
        <VisibilityField value={visibility} onChange={setVisibility} moderated={moderated} />
        {alert && <p className="state-error" role="alert">{alert}</p>}
        <DialogButtons submit={t('save')} onCancel={onClose} />
      </Form>
    </ActionDialog>
  );
}
