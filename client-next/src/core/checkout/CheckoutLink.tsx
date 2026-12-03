import { Link, useMatch, useSearchParams } from 'react-router-dom';
import type { AppNode } from '../api/nodes';
import { useLinkedNode } from '../hooks/queries';
import { useT } from '../i18n';

/**
 * "Working copy: <link>" on a checked-out original, "Original: <link>" on a working copy; nothing when the
 * other node cannot be read. On the browse and search pages the link selects it, elsewhere it opens it.
 */
export function CheckoutLink({ node }: { node: AppNode }) {
  const t = useT();
  const linked = useLinkedNode(node).data;
  const [params] = useSearchParams();
  const selects = !!useMatch('/browse/:folderId') || !!useMatch('/search');
  if (!linked) return null;
  const search = new URLSearchParams(params);
  search.set('sel', linked.id);
  return (
    <p className="checkout-link">
      {t(node.workingCopy ? 'originalLink' : 'workingCopy')}: <Link to={selects ? `?${search}` : `/document/${linked.id}`}>{linked.name}</Link>
    </p>
  );
}
