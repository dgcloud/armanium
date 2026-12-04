// Asks before unsaved form changes are left behind. The app's BrowserRouter has no navigation
// blocking (useBlocker needs a data router), so while a guard is set:
// - in-app navigations are caught where React Router makes them, history.pushState/replaceState; a held
//   navigation is replayed after a yes, and React Router is told with a popstate event (it reads the location then);
// - Back/Forward (popstate) are undone at once with history.go, before React Router sees them, then asked about;
//   after a yes the same step is taken again (only the first one: those made while asking are only undone).
//   React Router keeps its entry index in history.state.idx.
// - reloading or closing the tab gets the browser's own question (beforeunload).
// Nothing stays patched once the guard is cleared. One popstate listener stays, doing nothing without a guard:
// listeners on window run in the order they were added (capture or not), and it must run before React Router's.

type Confirm = () => Promise<boolean>;

let guard: Confirm | null = null;
let uninstall: (() => void) | null = null;
let onPopState: ((e: PopStateEvent) => void) | null = null;

// Added when the module loads, before the router adds its own (not in unit tests, which run without a window).
if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => onPopState?.(e));

/** Whether the navigation to `url` leaves what the panel shows: another page or another selected item. */
function leaves(url: string | URL): boolean {
  const next = new URL(url, window.location.href);
  const sel = (search: string) => new URLSearchParams(search).get('sel');
  return next.pathname !== window.location.pathname || sel(next.search) !== sel(window.location.search);
}

const indexOf = (state: unknown): number | undefined => {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : undefined;
};

function install(): () => void {
  const { history } = window;
  let current = indexOf(history.state);
  // Set while our own history.go undoes a Back/Forward: that popstate is swallowed too.
  let undoing: (() => void) | null = null;
  // Set while a Back/Forward waits for its answer.
  let asked = false;

  const patched = (['pushState', 'replaceState'] as const).map((method) => {
    const own = Object.getOwnPropertyDescriptor(history, method);
    const original = history[method].bind(history);
    history[method] = (state: unknown, unused: string, url?: string | URL | null) => {
      if (!guard || url == null || !leaves(url)) {
        original(state, unused, url);
        current = indexOf(history.state);
        return;
      }
      void confirmLeave().then((ok) => {
        if (!ok) return;
        original(state, unused, url);
        window.dispatchEvent(new PopStateEvent('popstate', { state }));
      });
    };
    return () => (own ? Object.defineProperty(history, method, own) : delete (history as unknown as Record<string, unknown>)[method]);
  });

  onPopState = (e: PopStateEvent) => {
    if (undoing) {
      e.stopImmediatePropagation();
      const done = undoing;
      undoing = null;
      return done();
    }
    const next = indexOf(e.state);
    // shortcut: an entry without React Router's index (not made by this app) is let through unasked.
    if (!guard || next === undefined || current === undefined || next === current) {
      current = next;
      return;
    }
    e.stopImmediatePropagation();
    const delta = next - current;
    const undone = new Promise<void>((resolve) => (undoing = resolve));
    history.go(-delta);
    // Back/Forward while the question is open are only undone: one question, one step after a yes.
    if (asked) return;
    asked = true;
    void Promise.all([confirmLeave(), undone]).then(([ok]) => {
      asked = false;
      // After a yes the guard is gone (see confirmLeave), so React Router sees this step.
      if (ok) history.go(delta);
    });
  };

  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = '';
  };

  window.addEventListener('beforeunload', onBeforeUnload);
  return () => {
    patched.forEach((restore) => restore());
    // Kept until our own undo step has passed, so React Router never sees it.
    const mine = onPopState;
    const drop = () => onPopState === mine && (onPopState = null);
    const done = undoing;
    if (!done) drop();
    else undoing = () => (done(), drop());
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
}

/**
 * While set, leaving the shown item (navigating in the app, Back/Forward, hiding the panel, signing out,
 * switching the language, reloading) asks `confirm` first.
 */
export function setLeaveGuard(confirm: Confirm | null) {
  guard = confirm;
  if (confirm && !uninstall) uninstall = install();
  if (!confirm && uninstall) {
    uninstall();
    uninstall = null;
  }
}

/** Clears `confirm` if it is still the guard (not one a form mounted since has set, e.g. after a layout switch). */
export function clearLeaveGuard(confirm: Confirm) {
  if (guard === confirm) setLeaveGuard(null);
}

/** Asks the guard, if one is set; true when there is nothing to lose. After a yes the guard is cleared. */
export async function confirmLeave(): Promise<boolean> {
  if (!guard) return true;
  const ok = await guard();
  if (ok) setLeaveGuard(null);
  return ok;
}
