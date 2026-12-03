import type { AppNode } from '../api/nodes';
import type { Translate } from '../i18n';
import type { Messages } from '../i18n/en';
import { writeError, type WriteError } from './errors';

/** At most this many requests of a batch (copy, move, delete) run at once. */
export const BATCH_CONCURRENCY = 3;

export interface ItemResult<T> {
  item: T;
  /** Set when the item failed. */
  error?: unknown;
}

/**
 * Runs `fn` for every item, at most `limit` at a time, and never stops at a failure: each item gets
 * its own result, in the order of `items`. The repository has no transaction over several items, so
 * a batch can partly succeed.
 */
export async function runBatch<T>(items: T[], fn: (item: T) => Promise<unknown>, limit = BATCH_CONCURRENCY): Promise<ItemResult<T>[]> {
  const results: ItemResult<T>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        await fn(items[i]);
        results[i] = { item: items[i] };
      } catch (error) {
        results[i] = { item: items[i], error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export interface BatchSummary {
  done: AppNode[];
  failed: { node: AppNode; reason: WriteError }[];
}

/** The nodes that succeeded and, for each failure, why (as `writeError` reads the repository's answer). */
export function summarise(results: ItemResult<AppNode>[], reason: (error: unknown) => WriteError = writeError): BatchSummary {
  return {
    done: results.filter((r) => !('error' in r)).map((r) => r.item),
    failed: results.filter((r) => 'error' in r).map((r) => ({ node: r.item, reason: reason(r.error) })),
  };
}

const REASON: Record<WriteError, keyof Messages> = {
  duplicate: 'reasonDuplicate',
  locked: 'reasonLocked',
  forbidden: 'reasonForbidden',
  notFound: 'reasonNotFound',
  invalidName: 'reasonFailed',
  tooLarge: 'reasonFailed',
  quota: 'reasonQuota',
  network: 'reasonNetwork',
  failed: 'reasonFailed',
};

/** Why one item failed, as a phrase ("not allowed"); a lock says "or something in it" only for a folder (or an unknown item). */
export const reasonText = (t: Translate, reason: WriteError, isFolder = true) =>
  t(reason === 'locked' && !isFolder ? 'reasonLockedFile' : REASON[reason]);

/**
 * One sentence for a finished batch: e.g. "3 moved to “Archive”." or "2 moved to “Archive”, 1 failed:
 * a.txt (an item with that name already exists there)." `doneKeys` are the texts for one and for
 * several items done (with {name}, {count} and the caller's `vars`).
 */
export function batchText(t: Translate, summary: BatchSummary, doneKeys: [keyof Messages, keyof Messages], vars: Record<string, string> = {}): string {
  const { done, failed } = summary;
  const doneText =
    done.length === 1
      ? t(doneKeys[0], { ...vars, name: done[0].name, count: '1' })
      : t(doneKeys[1], { ...vars, count: String(done.length) });
  if (failed.length === 0) return doneText;
  const list = failed.map((f) => t('batchFailedItem', { name: f.node.name, reason: reasonText(t, f.reason, f.node.isFolder) })).join('; ');
  const failedText = t(failed.length === 1 ? 'batchFailedOne' : 'batchFailedMany', { count: String(failed.length), list });
  return done.length === 0 ? failedText : `${doneText} ${failedText}`;
}
