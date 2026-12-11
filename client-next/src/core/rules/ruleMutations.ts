import { hashKey, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { refreshNode } from '../actions/mutations';
import type { AppNode } from '../api/nodes';
import { createRule, deleteRule, updateRule } from '../api/rules';
import { queryKeys } from '../hooks/queries';

/**
 * After a rule write: every rule query (this folder's, what folders below inherit, the listings' indicator) and the
 * folder with the lists showing it (the first rule adds `rule:rules`, removing the last one takes it away).
 */
const useRuleWrite = <V,>(write: (folder: AppNode, vars: V) => Promise<unknown>, gone?: (folder: AppNode, vars: V) => QueryKey) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ folder, ...vars }: { folder: AppNode } & V) => write(folder, vars as V),
    onSettled: async (_data, error, { folder, ...vars }) => {
      // A deleted rule's detail is not asked for again (it would be a 404): dropped once nothing shows it.
      const deleted = !error && gone ? hashKey(gone(folder, vars as V)) : null;
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.rules(), predicate: (q) => q.queryHash !== deleted }),
        refreshNode(qc, folder),
      ]);
      const query = deleted ? qc.getQueryCache().get(deleted) : undefined;
      if (query && query.getObserversCount() === 0) qc.getQueryCache().remove(query);
    },
  });
};

/** Creates a rule (no `ruleId`) or replaces one with `body`, the whole rule. */
export const useSaveRule = () =>
  useRuleWrite((folder, { ruleId, body }: { ruleId?: string; body: Record<string, unknown> }) =>
    ruleId ? updateRule(folder.id, ruleId, body) : createRule(folder.id, body));

export const useDeleteRule = () =>
  useRuleWrite((folder, { ruleId }: { ruleId: string }) => deleteRule(folder.id, ruleId), (folder, { ruleId }) => queryKeys.rule(folder.id, ruleId));
