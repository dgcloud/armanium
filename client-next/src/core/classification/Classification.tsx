import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useMatch, useSearchParams } from 'react-router-dom';
import { refreshNode } from '../actions/mutations';
import { can } from '../actions/permissions';
import { unlinkCategory } from '../api/categories';
import { errorSummary, httpStatus } from '../api/client';
import type { AppNode, Page } from '../api/nodes';
import { DEFAULT_SEARCH, type SearchParams } from '../api/search';
import { addTag, removeTag, tagsStartingWith, type AppTag } from '../api/tags';
import { useAuth } from '../auth/AuthContext';
import { getConfig } from '../config/config';
import { queryKeys, useNodeCategories, useNodeTags, useTagSuggestions } from '../hooks/queries';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { useDebounced } from '../hooks/useDebounced';
import { useT } from '../i18n';
import { CloseIcon, useNotify } from '../notifications';
import { searchOrigin } from '../search/common';
import { parseSearchUrl, searchUrl } from '../search/searchUrl';
import { CategoryDialog } from './CategoryDialog';
import { CollapsibleGroup, type GroupsState } from './CollapsibleGroup';

/**
 * Writes one change of the node's tags or categories and says whether it was made; the outcome is announced. A change with
 * a `key` already waiting or being written (a second press on the same remove button) is not made again.
 */
export type Classify = (
  write: () => Promise<void>,
  done: string,
  failed: (reason: string, status?: number) => string,
  key?: string,
) => Promise<boolean>;

/**
 * Changes are written one after another, in the order asked for (`busy` while one is written): after each, made or not,
 * the list under `listKey` and the node (its aspects and properties changed) are read again; search results are marked
 * stale (the index lags behind).
 */
function useClassify(node: AppNode, listKey: readonly unknown[]): { run: Classify; busy: boolean } {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const queued = useRef(new Set<string>());
  const mutation = useMutation({
    mutationFn: (write: () => Promise<void>) => write(),
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: listKey }),
      refreshNode(qc, node),
      qc.invalidateQueries({ queryKey: queryKeys.search(), refetchType: 'none' }),
    ]),
  });
  const write = async (change: () => Promise<void>, done: string, failed: (reason: string, status?: number) => string) => {
    try {
      await mutation.mutateAsync(change);
      notify({ kind: 'success', text: done });
      return true;
    } catch (error) {
      const status = httpStatus(error);
      // No answer, or one from a proxy or a failing server: the change may have been made.
      const reason = status === undefined || status >= 500 ? t('classLost') : errorSummary(error).replace(/^\d+ /, '') || t('classRefused');
      notify({ kind: 'error', text: failed(reason, status) });
      return false;
    }
  };
  const run: Classify = (change, done, failed, key) => {
    // A ref, not isPending: a second press before the next render must not queue a second write.
    if (key !== undefined && queued.current.has(key)) return Promise.resolve(false);
    if (key !== undefined) queued.current.add(key);
    const result = queue.current.then(() => write(change, done, failed)).finally(() => key !== undefined && queued.current.delete(key));
    queue.current = result.catch(() => undefined);
    return result;
  };
  return { run, busy: mutation.isPending };
}

/**
 * Watches an entry being removed: when it leaves the list and focus was lost with it (focus anywhere else is left alone),
 * focus goes to the remove button of the next entry still listed, else the previous one, else to `fallback` (the Add control).
 */
function useFocusAfterRemoval(ids: string[], list: React.RefObject<HTMLUListElement | null>, fallback: () => HTMLElement | null) {
  const watched = useRef(new Set<string>());
  const shown = useRef(ids);
  useEffect(() => {
    const before = shown.current;
    shown.current = ids;
    for (const id of watched.current) {
      if (ids.includes(id)) continue;
      watched.current.delete(id);
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) continue;
      const at = before.indexOf(id);
      const next = [...before.slice(at + 1), ...before.slice(0, Math.max(at, 0)).reverse()].find((x) => ids.includes(x));
      const button = next === undefined ? null : list.current?.querySelectorAll<HTMLElement>('.class-chip-remove')[ids.indexOf(next)];
      (button ?? fallback())?.focus();
    }
  });
  return (id: string) => watched.current.add(id);
}

/** Tags and categories of the node, each part as the config allows: shown, and with update permission added and removed at once. */
export function Classification({ node, groups }: { node: AppNode; groups: GroupsState }) {
  const { tags, categories } = getConfig().classification;
  return (
    <>
      {tags && <Tags node={node} groups={groups} />}
      {categories && <Categories node={node} groups={groups} />}
    </>
  );
}

/** Where a tag or category links to: the search for it, in the scope searched now (on the search page) or the node's site or root. */
function useSearchLink(node: AppNode) {
  const location = useLocation();
  const onSearch = useMatch('/search') !== null;
  const [url] = useSearchParams();
  const here = useNodeLocation(node);
  const searched = parseSearchUrl(url, getConfig().searchFacets);
  const scope = onSearch ? { siteId: searched.siteId, root: searched.root } : { siteId: here.siteId, root: here.root ?? null };
  const state = searchOrigin(location);
  return (filter: Partial<SearchParams>) => ({ to: `/search?${searchUrl({ ...DEFAULT_SEARCH, ...scope, ...filter }).toString()}`, state });
}

function Tags({ node, groups }: { node: AppNode; groups: GroupsState }) {
  const t = useT();
  const userId = useAuth().user?.id ?? null;
  const mayEdit = can(node, 'update', userId);
  const query = useNodeTags(node.id, true);
  const tags = query.data?.pages.flatMap((p) => p.items) ?? [];
  const write = useClassify(node, queryKeys.nodeTags(node.id));
  const link = useSearchLink(node);
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const watchRemoval = useFocusAfterRemoval(tags.map((x) => x.id), list, () => field.current);
  const remove = (tag: AppTag) => {
    watchRemoval(tag.id);
    void write.run(
      () => removeTag(node.id, tag.id),
      t('tagRemoved', { tag: tag.tag, name: node.name }),
      (reason) => t('tagNotRemoved', { tag: tag.tag, name: node.name, reason }),
      `remove ${tag.id}`,
    );
  };
  return (
    <CollapsibleGroup id="@tags" label={t('classTags')} className="class-group" groups={groups}>
      {query.isError ? (
        <p className="state-error">{t('tagsLoadError')}</p>
      ) : query.isPending ? (
        <p className="muted" role="status">{t('loading')}</p>
      ) : tags.length === 0 ? (
        <p className="muted">{t('tagsNone')}</p>
      ) : (
        <ul ref={list} className="class-chips" aria-label={t('classTags')}>
          {tags.map((tag) => {
            const to = link({ tag: tag.tag });
            return (
              <li key={tag.id} className="class-chip">
                <Link className="class-chip-text" to={to.to} state={to.state} title={tag.tag}>{tag.tag}</Link>
                {mayEdit && (
                  <button
                    type="button"
                    className="class-chip-remove"
                    aria-label={t('tagRemove', { tag: tag.tag })}
                    onClick={() => remove(tag)}
                  >
                    <CloseIcon />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mayEdit && <AddTag node={node} tags={tags} run={write.run} field={field} />}
    </CollapsibleGroup>
  );
}

/** Adds a tag the node does not have yet (compared without letter case: the repository lower-cases tags). */
function AddTag({ node, tags, run, field }: {
  node: AppNode;
  tags: AppTag[];
  run: Classify;
  field: React.RefObject<HTMLInputElement | null>;
}) {
  const t = useT();
  const qc = useQueryClient();
  const has = (tag: string) => tags.some((x) => x.tag.toLowerCase() === tag.toLowerCase());
  // At its turn the list may have been read again since this render (an earlier add of the same tag).
  const hasNow = (tag: string) => !!qc.getQueryData<InfiniteData<Page<AppTag>>>(queryKeys.nodeTags(node.id))
    ?.pages.some((p) => p.items.some((x) => x.tag.toLowerCase() === tag.toLowerCase()));
  return (
    <TagField
      label={t('tagAdd')}
      action={t('classAdd')}
      field={field}
      exclude={has}
      check={(tag) => (has(tag) ? t('tagDuplicate', { tag }) : null)}
      onTag={(tag) => hasNow(tag) || run(
        () => addTag(node.id, tag),
        t('tagAdded', { tag, name: node.name }),
        // 422: a character a node name may not have; the repository's own text is a technical integrity report.
        (reason, status) => t('tagNotAdded', { tag, name: node.name, reason: status === 422 ? t('tagNotAllowed') : reason }),
      )}
    />
  );
}

/** A tag is a node name in the repository, which takes at most 255 characters. */
const TAG_MAX_LENGTH = 255;

/**
 * A field for a tag (Enter takes what was typed, trimmed) and, as the user types, existing tags to pick from, without those
 * `exclude` names. `check` gives a problem with the tag, shown at the field. A tag taken empties the field at once, so the
 * user can type the next one (one still waiting is not taken twice); `onTag` runs one after another and says whether it
 * succeeded: if not, the text comes back into the field unless the user has typed something else meanwhile.
 */
export function TagField({ label, action, field, exclude = () => false, check = () => null, onTag }: {
  label: string;
  action: string;
  field?: React.RefObject<HTMLInputElement | null>;
  exclude?: (tag: string) => boolean;
  check?: (tag: string) => string | null;
  onTag: (tag: string) => Promise<boolean> | boolean;
}) {
  const t = useT();
  const id = useId();
  const own = useRef<HTMLInputElement>(null);
  const input = field ?? own;
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const term = useDebounced(text.trim(), 300);
  const suggestions = useTagSuggestions(term, tagsStartingWith(term) !== null);
  // The answer is for the debounced text: what no longer starts with the text typed now is not offered meanwhile.
  const typed = text.trim().toLowerCase();
  const offered = typed ? (suggestions.data ?? []).filter((s) => s.tag.startsWith(typed) && !exclude(s.tag)) : [];

  // The tags taken and not yet answered for: each waits for the one before (one write at a time, nothing dropped).
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(new Set<string>());
  const take = (raw: string) => {
    const tag = raw.trim();
    input.current?.focus();
    if (!tag) return;
    const found = check(tag);
    setProblem(found);
    if (found) return;
    setText('');
    const same = tag.toLowerCase();
    if (queued.current.has(same)) return;
    queued.current.add(same);
    queue.current = queue.current
      .then(async () => {
        if (!(await onTag(tag))) setText((now) => (now.trim() ? now : raw));
      })
      .catch(() => setText((now) => (now.trim() ? now : raw)))
      .finally(() => queued.current.delete(same));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    take(text);
  };

  return (
    <div className="tag-add">
      <form className="field" onSubmit={submit}>
        <label htmlFor={id}>{label}</label>
        <div className="tag-add-row">
          <input
            ref={input}
            id={id}
            value={text}
            maxLength={TAG_MAX_LENGTH}
            autoComplete="off"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-error` : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setProblem(null);
            }}
          />
          <button type="submit" className="btn">{action}</button>
        </div>
        {problem && <span id={`${id}-error`} className="field-error" role="alert">{problem}</span>}
      </form>
      {offered.length > 0 && (
        <ul className="tag-suggestions" aria-label={t('tagSuggestions')}>
          {offered.map((s) => (
            <li key={s.id}>
              <button type="button" className="btn tag-suggestion" onClick={() => take(s.tag)}>{s.tag}</button>
            </li>
          ))}
        </ul>
      )}
      <span className="visually-hidden" role="status">{offered.length ? t('tagSuggestionsCount', { count: String(offered.length) }) : ''}</span>
    </div>
  );
}

function Categories({ node, groups }: { node: AppNode; groups: GroupsState }) {
  const t = useT();
  const userId = useAuth().user?.id ?? null;
  const mayEdit = can(node, 'update', userId);
  const query = useNodeCategories(node.id, true);
  const categories = query.data?.pages.flatMap((p) => p.items) ?? [];
  const write = useClassify(node, queryKeys.nodeCategories(node.id));
  const [adding, setAdding] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const watchRemoval = useFocusAfterRemoval(categories.map((c) => c.id), list, () => addButton.current);
  const link = useSearchLink(node);
  const pathId = useId();
  // No category endpoints (a repository older than ACS 7.4): the part is left out, without a message.
  if (httpStatus(query.error) === 404) return null;
  const remove = (id: string, name: string) => {
    watchRemoval(id);
    void write.run(
      () => unlinkCategory(node.id, id),
      t('categoryRemoved', { category: name, name: node.name }),
      (reason) => t('categoryNotRemoved', { category: name, name: node.name, reason }),
      `remove ${id}`,
    );
  };
  return (
    <CollapsibleGroup id="@categories" label={t('classCategories')} className="class-group" groups={groups}>
      {query.isError ? (
        <p className="state-error">{t('categoriesLoadError')}</p>
      ) : query.isPending ? (
        <p className="muted" role="status">{t('loading')}</p>
      ) : categories.length === 0 ? (
        <p className="muted">{t('categoriesNone')}</p>
      ) : (
        <ul ref={list} className="class-chips" aria-label={t('classCategories')}>
          {categories.map((c, i) => {
            const to = link({ category: c.id });
            return (
              <li key={c.id} className="class-chip">
                {/* The name is the link; the path above it is told apart, and read as the link's description. */}
                <Link className="class-chip-text" to={to.to} state={to.state} title={c.name} aria-describedby={c.path.length > 1 ? `${pathId}-${i}` : undefined}>
                  {c.name}
                </Link>{' '}
                {c.path.length > 1 && (
                  <span id={`${pathId}-${i}`} className="class-chip-path" title={c.path.join(' / ')}>
                    <span className="visually-hidden">{t('categoryIn')} </span>
                    {c.path.slice(0, -1).join(' / ')}
                  </span>
                )}
                {mayEdit && (
                  <button
                    type="button"
                    className="class-chip-remove"
                    aria-label={t('categoryRemove', { category: c.name })}
                    onClick={() => remove(c.id, c.name)}
                  >
                    <CloseIcon />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mayEdit && (
        <div className="quick-actions">
          <button ref={addButton} type="button" className="btn" aria-disabled={write.busy || undefined} onClick={() => !write.busy && setAdding(true)}>
            {t('categoryAdd')}
          </button>
        </div>
      )}
      {adding && (
        <CategoryDialog node={node} linked={new Set(categories.map((c) => c.id))} busy={write.busy} run={write.run} onClose={() => setAdding(false)} />
      )}
    </CollapsibleGroup>
  );
}
