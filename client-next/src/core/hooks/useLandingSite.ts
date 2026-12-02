import { arrangeSites, isVisibleSite } from '../api/sites';
import { useAuth } from '../auth/AuthContext';
import { getLastSite } from '../storage';
import { useFetchUntil, usePinnedSites, useSite, useSiteList } from './queries';

type Landing = { state: 'loading' | 'error' | 'none'; siteId: null } | { state: 'ready'; siteId: string };

/**
 * The site to start in: the one last visited if the user can still see it, else the first pinned
 * site, else the first site of the list. `none` when there is no site at all.
 */
export function useLandingSite(): Landing {
  const { user } = useAuth();
  const last = user ? getLastSite(user.id) : null;
  const lastSite = useSite(last);
  const pinned = usePinnedSites();
  const list = useSiteList();
  const arranged = arrangeSites(pinned.data ?? [], list.data?.pages.map((p) => p.items) ?? [], 1);
  const lastVisible = !!lastSite.data && isVisibleSite(lastSite.data);
  // The first page can hold nothing the user may see (hidden moderated sites): go on until it does.
  useFetchUntil(list, lastVisible || arranged.pinned.length > 0 || arranged.others.length > 0);

  if (last && lastSite.isPending) return { state: 'loading', siteId: null };
  if (lastVisible) return { state: 'ready', siteId: last! };
  if (pinned.isPending) return { state: 'loading', siteId: null };
  const first = arranged.pinned[0] ?? arranged.others[0];
  if (first) return { state: 'ready', siteId: first.id };
  if (list.isError) return { state: 'error', siteId: null };
  return { state: list.isPending || list.hasNextPage ? 'loading' : 'none', siteId: null };
}
