import { useLocation, useSearchParams, type Location } from 'react-router-dom';
import { parseHighlight, type SearchParams } from '../api/search';
import { getConfig, type SearchFacetConfig } from '../config/config';
import { useSite } from '../hooks/queries';
import { useLanguage, useT, type Language, type Translate } from '../i18n';
import { useChangeSearch } from '../routerLocation';
import { parseSearchUrl, searchUrl } from './searchUrl';

export { closeSearchTarget } from './searchUrl';

/** Text with the matched words in `<mark>`; built from the parsed markers, never from server HTML. */
export function Highlight({ snippet }: { snippet: string }) {
  return <>{parseHighlight(snippet).map((part, i) => (part.mark ? <mark key={i}>{part.text}</mark> : part.text))}</>;
}

/** A site's title; the short name is no name for people, so it is never shown. */
export function useSiteTitle(siteId: string | null): string {
  const t = useT();
  const site = useSite(siteId);
  if (!siteId) return '';
  return site.data?.title ?? (site.isError ? t('siteUnknown') : '…');
}

export function SiteTitle({ siteId }: { siteId: string }) {
  return <>{useSiteTitle(siteId)}</>;
}

const BUILT_IN_LABEL = {
  site: 'facetSite',
  fileType: 'facetFileType',
  creator: 'facetCreator',
  tags: 'facetTags',
  modified: 'facetModified',
} as const;

export function facetLabel(facet: SearchFacetConfig, t: Translate, language: Language): string {
  if (facet.kind !== 'field') return t(BUILT_IN_LABEL[facet.kind]);
  return facet.label?.[language] ?? facet.label?.en ?? Object.values(facet.label ?? {})[0] ?? facet.field;
}

export const useFacetLabel = () => {
  const t = useT();
  const { language } = useLanguage();
  return (facet: SearchFacetConfig) => facetLabel(facet, t, language);
};

/** Router state of a search: where the user was when it started, so "Close search" can go back there. */
export interface SearchOrigin {
  from: string;
}

/** The state for a navigation to a search from `location`; from a search, that search's own origin (if any). */
export function searchOrigin(location: Location): SearchOrigin | null {
  if (location.pathname === '/search') return (location.state as SearchOrigin | null) ?? null;
  return { from: `${location.pathname}${location.search}` };
}

/** A change of the search, applied to the search the browser shows now (see `latestSearchParams`). */
export type SearchEdit = (current: SearchParams) => SearchParams;

/**
 * The search in the URL and a way to change it. A change is a new history entry (Back returns to
 * the previous results) and drops the selection, which may not be among the new results.
 */
export function useSearchState() {
  const facets = getConfig().searchFacets;
  const [url] = useSearchParams();
  const change = useChangeSearch();
  const { state } = useLocation();
  const params = parseSearchUrl(url, facets);
  // The router state (where the search started) goes along with every change of the search.
  const update = (edit: SearchEdit) => change((latest) => searchUrl(edit(parseSearchUrl(latest, facets))), { state });
  return { params, facets, selectedId: url.get('sel'), update };
}
