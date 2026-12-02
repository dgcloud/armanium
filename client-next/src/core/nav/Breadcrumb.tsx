import { Link } from 'react-router-dom';
import type { PathElement } from '../api/nodes';
import { useT } from '../i18n';

export function Breadcrumb({ crumbs }: { crumbs: PathElement[] }) {
  const t = useT();
  return (
    <nav className="breadcrumb" aria-label={t('breadcrumb')}>
      <ol>
        {crumbs.map((c, i) => (
          <li key={c.id}>
            {i === crumbs.length - 1 ? (
              <span aria-current="page">{c.name}</span>
            ) : (
              <Link to={`/browse/${c.id}`}>{c.name}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
