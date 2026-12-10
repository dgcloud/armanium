import { useId, useState } from 'react';
import { Button } from 'react-aria-components';
import { useLocation } from 'react-router-dom';
import { searchQuery, type DateRange, type FacetBucket, type SearchParams } from '../api/search';
import { CategoryFilter } from '../classification/CategoryTree';
import { useCategoryPath } from '../hooks/queries';
import type { SearchFacetConfig } from '../config/config';
import { formatNumber } from '../format';
import { useSearch } from '../hooks/queries';
import { useLanguage, useT } from '../i18n';
import { SiteTitle, useFacetLabel, useSearchState, type SearchEdit } from './common';
import { isoDay, searchUrl, toggleValue } from './searchUrl';

function ValueFacet({ facet, buckets, params, update }: {
  facet: SearchFacetConfig;
  buckets: FacetBucket[];
  params: SearchParams;
  update: (edit: SearchEdit) => void;
}) {
  const t = useT();
  const { language } = useLanguage();
  const label = useFacetLabel()(facet);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const selected = params.filters[facet.id] ?? [];
  if (buckets.length === 0 && selected.length === 0) return null;
  // Selected values stay visible when the list is collapsed.
  const shown = buckets.filter((b, i) => expanded || i < facet.size || selected.includes(b.value));
  return (
    <fieldset className="facet">
      <legend>{label}</legend>
      <ul id={listId}>
        {shown.map((b) => (
          <li key={b.value}>
            <label className="facet-option">
              <input
                type="checkbox"
                checked={selected.includes(b.value)}
                onChange={(e) => update((p) => toggleValue(p, facet.id, b.value, e.target.checked))}
              />
              <span className="facet-label">{facet.kind === 'site' ? <SiteTitle siteId={b.value} /> : b.label}</span>
              <span className="facet-count">{formatNumber(b.count, language)}</span>
            </label>
          </li>
        ))}
      </ul>
      {buckets.length > facet.size && (
        <Button className="link-btn" aria-expanded={expanded} aria-controls={listId} onPress={() => setExpanded(!expanded)}>
          {t(expanded ? 'showFewer' : 'showMore')}
        </Button>
      )}
    </fieldset>
  );
}

const RANGES: { value: DateRange | null; label: 'dateAny' | 'dateWeek' | 'dateMonths3' | 'dateYear' | 'dateCustom' }[] = [
  { value: null, label: 'dateAny' },
  { value: 'week', label: 'dateWeek' },
  { value: 'months3', label: 'dateMonths3' },
  { value: 'year', label: 'dateYear' },
  { value: 'custom', label: 'dateCustom' },
];

function ModifiedFacet({ facet, params, update }: { facet: SearchFacetConfig; params: SearchParams; update: (edit: SearchEdit) => void }) {
  const t = useT();
  const name = useId();
  const label = useFacetLabel()(facet);
  const setDay = (key: 'from' | 'to', raw: string) => update((p) => ({ ...p, [key]: isoDay(raw) }));
  return (
    <fieldset className="facet">
      <legend>{label}</legend>
      <ul>
        {RANGES.map((r) => (
          <li key={r.label}>
            <label className="facet-option">
              <input
                type="radio"
                name={name}
                checked={params.modified === r.value}
                onChange={() => update((p) => ({ ...p, modified: r.value, from: null, to: null }))}
              />
              <span className="facet-label">{t(r.label)}</span>
            </label>
          </li>
        ))}
      </ul>
      {params.modified === 'custom' && (
        <div className="date-range">
          <label>
            {t('dateFrom')}
            <input type="date" value={params.from ?? ''} max={params.to ?? undefined} onChange={(e) => setDay('from', e.target.value)} />
          </label>
          <label>
            {t('dateTo')}
            <input type="date" value={params.to ?? ''} min={params.from ?? undefined} onChange={(e) => setDay('to', e.target.value)} />
          </label>
        </div>
      )}
    </fieldset>
  );
}

/** The browse Filter section's quick filters, as toggles of the current search. */
function QuickFilters({ facets, params, update }: { facets: SearchFacetConfig[]; params: SearchParams; update: (edit: SearchEdit) => void }) {
  const t = useT();
  const options = [
    { label: t('quickMine'), on: params.mine, set: (on: boolean) => ({ mine: on }) },
    // Only with a Modified facet: without it the URL drops the date.
    ...(facets.some((f) => f.kind === 'modified')
      ? [{ label: t('quickWeek'), on: params.modified === 'week', set: (on: boolean) => ({ modified: on ? ('week' as const) : null, from: null, to: null }) }]
      : []),
    { label: t('quickLocked'), on: params.locked, set: (on: boolean) => ({ locked: on }) },
  ];
  return (
    <fieldset className="facet">
      <legend>{t('quickFilters')}</legend>
      <ul>
        {options.map((o) => (
          <li key={o.label}>
            <label className="facet-option">
              <input type="checkbox" checked={o.on} onChange={(e) => update((p) => ({ ...p, ...o.set(e.target.checked) }))} />
              <span className="facet-label">{o.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/**
 * The categories as a tree to move through, like folders: a category lists what is linked to it (and, unless switched off,
 * to the categories below it). Opened, and the path to the category expanded, when the search has one.
 */
function CategoryFacet({ params, update }: { params: SearchParams; update: (edit: SearchEdit) => void }) {
  const t = useT();
  const { state } = useLocation();
  const path = useCategoryPath(params.category);
  return (
    <CategoryFilter
      to={(c) => `/search?${searchUrl({ ...params, category: c.id }).toString()}`}
      state={state}
      current={params.category}
      path={path.data}
    >
      {params.category !== null && (
        <label className="facet-option">
          <input type="checkbox" checked={!params.categoryOnly} onChange={(e) => update((p) => ({ ...p, categoryOnly: !e.target.checked }))} />
          <span className="facet-label">{t('categorySubcategories')}</span>
        </label>
      )}
    </CategoryFilter>
  );
}

/** Left panel on the search page ("Refine"): the configured facets of the current search. */
export function SearchFacets() {
  const t = useT();
  const { params, facets, update } = useSearchState();
  const results = useSearch(params);
  if (searchQuery(params) === null) return <p className="muted">{t('refineEmpty')}</p>;
  const first = results.data?.pages[0];
  if (!first) return results.isError ? null : <p className="muted">{t('loading')}</p>;
  return (
    <div className="facets">
      <QuickFilters facets={facets} params={params} update={update} />
      <CategoryFacet params={params} update={update} />
      {facets.map((facet) =>
        facet.kind === 'modified' ? (
          <ModifiedFacet key={facet.id} facet={facet} params={params} update={update} />
        ) : facet.kind === 'site' && (params.siteId || params.root) ? null : (
          <ValueFacet key={facet.id} facet={facet} buckets={first.facets[facet.id] ?? []} params={params} update={update} />
        ),
      )}
    </div>
  );
}
