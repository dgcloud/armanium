// The items whose restore request is running, whoever started it: the trashcan's Restore, Restore to… or Undo after a
// delete. One guard for all of them, outside any component (a row is unmounted by a filter, a language switch or
// leaving the page and must still be busy when shown again). The query client survives those too, but a mutation in
// it would also keep the action host waiting for "idle".
const running = new Set<string>();
const listeners = new Set<() => void>();
let session = 0;
const emit = () => listeners.forEach((l) => l());

export const isRestoring = (id: string): boolean => running.has(id);
export const subscribeRestoring = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

/** Which session this is: a request started in an earlier one says nothing and changes nothing when it ends. */
export const restoreSession = (): number => session;

/** A restore of `id` starts. Returns what ends it (also when another session began since, then it leaves the new one alone). */
export function beginRestore(id: string): () => void {
  const mine = session;
  running.add(id);
  emit();
  return () => {
    if (mine !== session) return;
    running.delete(id);
    emit();
  };
}

/** The session ended (sign-out or a 401): nothing is in flight for whoever comes next. */
export function endRestores() {
  session++;
  running.clear();
  emit();
}
