// Customer extension entry. Customer forks edit only this folder (and their config
// files), so merging upstream updates to src/core/ never conflicts.
import type { CustomExtensions } from '../core/extensions';

export const custom: CustomExtensions = { messages: {} };
