import { Link } from 'react-router-dom';
import { isNotFoundOrForbidden } from '../api/client';
import { useT } from '../i18n';
import { PageHeading } from './PageHeading';

/** Full-width message in the main area: empty states and "not found / no access". */
export function StateMessage({
  title,
  text,
  role,
  home = false,
}: {
  title: string;
  text?: string;
  role?: 'alert' | 'status';
  home?: boolean;
}) {
  const t = useT();
  return (
    <div className="state-message" role={role}>
      <PageHeading>{title}</PageHeading>
      {text && <p className="muted">{text}</p>}
      {home && <Link to="/">{t('backToStart')}</Link>}
    </div>
  );
}

/** A node that could not be loaded: "not found or no access", or a general error. */
export function LoadFailed({ error, notFoundText }: { error: unknown; notFoundText: string }) {
  const t = useT();
  return isNotFoundOrForbidden(error) ? (
    <StateMessage role="alert" title={t('notFoundTitle')} text={notFoundText} home />
  ) : (
    <StateMessage role="alert" title={t('loadError')} home />
  );
}
