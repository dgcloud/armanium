import { MOBILE_QUERY } from '../hooks/useIsMobile';
import type { FormField, FormValue } from './resolve';

/** The unsaved values of an open properties form, and the layout it was opened in. */
export interface Draft {
  nodeId: string;
  userId: string | null;
  mobile: boolean;
  /** Its form unmounted by a layout switch: kept for the form in the new layout for HANDOVER_MS. */
  orphan?: boolean;
  draft: Record<string, FormValue>;
  edited: Record<string, FormField>;
}

// The only place unsaved values live outside a mounted form, so nothing else can bring them back. Crossing the mobile
// breakpoint moves the details between the side panel and a sheet, so the form unmounts and mounts again there: the
// new one adopts the draft of a form opened in the other layout (still mounted, or unmounted by the switch moments
// ago) for the same node and user. Save, Cancel, Discard, the form going away for any other reason and the session
// ending clear it, and a draft left by a switch that no form adopts lapses: values never come back later or reach
// another user. Save clears it when it starts (a switch while saving shows the item read-only, the outcome as a
// notice); a save that fails leaves the form, still open, to write it again.
let open: Draft | null = null;
const HANDOVER_MS = 1000;

// The node whose Properties tab starts in the form when it mounts next (Edit properties in the mobile More menu).
let editRequest: string | null = null;
export const requestPropertiesEdit = (nodeId: string) => void (editRequest = nodeId);
export const editRequested = (nodeId: string) => editRequest === nodeId;
export const clearEditRequest = (nodeId: string) => void (editRequest === nodeId && (editRequest = null));

/** The open form's draft, if it has unsaved values. */
export const currentDraft = () => open;

/** Sets the form's draft (`next`, null when it has none); `own` is what the form set before. */
export function writeDraft(next: Draft | null, own: Draft | null) {
  if (next || open === own) open = next;
}

/** The draft a form for `nodeId` mounting now takes over: one opened in the other layout, or left by a switch. */
export function adoptable(nodeId: string | null | undefined, userId?: string | null): Draft | null {
  if (!open || !nodeId || open.nodeId !== nodeId || (userId !== undefined && open.userId !== userId)) return null;
  return open.orphan || open.mobile !== window.matchMedia(MOBILE_QUERY).matches ? open : null;
}

/** The form of `own` unmounted: its values are dropped, or kept briefly for the new layout after a switch. */
export function leaveDraft(own: Draft | null, switched: boolean) {
  if (!own || open !== own) return;
  if (!switched) return dropDraft(own.nodeId);
  own.orphan = true;
  setTimeout(() => open === own && dropDraft(own.nodeId), HANDOVER_MS);
}

/** Drops the draft (of `nodeId`, or any) and a pending request to edit it: nothing can restore those values. */
export function dropDraft(nodeId?: string) {
  if (!nodeId || open?.nodeId === nodeId) open = null;
  if (!nodeId) editRequest = null;
  else clearEditRequest(nodeId);
}
