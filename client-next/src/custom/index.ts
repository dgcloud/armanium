// Customer extension entry. Customer forks edit only this folder (and their config
// files), so merging upstream updates to src/core/ never conflicts.
// documentActions: quick actions appended after View and Download in the document panel; each has
// `href(node)` or `run(node)`, see DocumentAction in core/documentActions.ts.
import type { CustomExtensions } from '../core/extensions';

export const custom: CustomExtensions = { messages: {} };
