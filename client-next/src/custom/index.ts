// Customer extension entry. Customer forks edit only this folder (and their config
// files), so merging upstream updates to src/core/ never conflicts.
// documentActions: actions on documents and folders, appended after the core ones. Each has
// `href(node)`, `run(node)` or a `dialog` component, `placements` ('create' menu, 'row' ⋯ menu,
// 'panel' quick actions, 'versions' in the Versions tab; default panel) and optionally `requires` ('create' | 'update' | 'delete'),
// see DocumentAction in core/documentActions.ts. Example:
//   documentActions: [{ id: 'audit', label: (t, n) => `Audit ${n.name}`, placements: ['row', 'panel'],
//     requires: 'update', isAvailable: (n) => n.isFile, run: (n) => console.log(n.id) }],
import type { CustomExtensions } from '../core/extensions';

export const custom: CustomExtensions = { messages: {} };
