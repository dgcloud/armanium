import { useT } from '../i18n';

/** Centred message in the preview area, optionally with a Download link. */
export function PreviewMessage({
  title,
  text,
  role,
  downloadUrl,
}: {
  title: string;
  text?: string;
  role: 'status' | 'alert';
  downloadUrl?: string;
}) {
  const t = useT();
  return (
    <div className="preview-message" role={role}>
      <p className="preview-message-title">{title}</p>
      {text && <p className="muted">{text}</p>}
      {downloadUrl && <a className="btn" href={downloadUrl}>{t('actionDownload')}</a>}
    </div>
  );
}
