import type { Node } from '@alfresco/js-api';
import { apis } from './client';

export const PAGE_SIZE = 50;

export interface PathElement {
  id: string;
  name: string;
}

export interface AppNode {
  id: string;
  name: string;
  /** cm:title, empty when not set. */
  title: string;
  description: string;
  isFolder: boolean;
  isFile: boolean;
  mimeType: string | null;
  sizeInBytes: number | null;
  /** ISO 8601, null when the server sent nothing. */
  createdAt: string | null;
  createdBy: string;
  modifiedAt: string | null;
  modifiedBy: string;
  /** cm:versionLabel, null for nodes without versions. */
  versionLabel: string | null;
  isLocked: boolean;
  /** Only set when the request asked for it (`include=isFavorite`). */
  isFavorite?: boolean;
  /** Ancestors from the repository root down to the parent; the node itself is not included. */
  pathElements: PathElement[];
}

export interface Page<T> {
  items: T[];
  totalItems: number;
  hasMoreItems: boolean;
  skipCount: number;
}

export type ChildKind = 'folders' | 'files';

export interface ListChildrenOptions {
  kind: ChildKind;
  /** Alfresco syntax, e.g. `['name ASC']` (the default). */
  orderBy?: string[];
  skipCount?: number;
  maxItems?: number;
}

const text = (v: unknown): string => (v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v));
const iso = (d: unknown): string | null => (d ? (d instanceof Date ? d.toISOString() : String(d)) : null);

export function mapNode(node: Node): AppNode {
  const props = (node.properties ?? {}) as Record<string, unknown>;
  return {
    id: node.id,
    name: node.name,
    title: text(props['cm:title']),
    description: text(props['cm:description']),
    isFolder: node.isFolder,
    isFile: node.isFile,
    mimeType: node.content?.mimeType ?? null,
    sizeInBytes: node.content?.sizeInBytes ?? null,
    createdAt: iso(node.createdAt),
    createdBy: node.createdByUser?.displayName ?? node.createdByUser?.id ?? '',
    modifiedAt: iso(node.modifiedAt),
    modifiedBy: node.modifiedByUser?.displayName ?? node.modifiedByUser?.id ?? '',
    versionLabel: text(props['cm:versionLabel']) || null,
    isLocked: node.isLocked ?? false,
    ...(node.isFavorite === undefined ? {} : { isFavorite: node.isFavorite }),
    pathElements: (node.path?.elements ?? []).map((e) => ({ id: e.id ?? '', name: e.name ?? '' })),
  };
}

export async function getNode(nodeId: string): Promise<AppNode> {
  const res = await apis.nodes.getNode(nodeId, {
    include: ['path', 'properties', 'isLocked', 'isFavorite'],
  });
  return mapNode(res.entry);
}

export async function listChildren(
  folderId: string,
  { kind, orderBy = ['name ASC'], skipCount = 0, maxItems = PAGE_SIZE }: ListChildrenOptions,
): Promise<Page<AppNode>> {
  const res = await apis.nodes.listNodeChildren(folderId, {
    include: ['properties', 'isLocked'],
    where: kind === 'folders' ? '(isFolder=true)' : '(isFile=true)',
    orderBy,
    skipCount,
    maxItems,
  });
  const entries = res.list?.entries ?? [];
  const pagination = res.list?.pagination;
  return {
    items: entries.map((e) => mapNode(e.entry)),
    totalItems: pagination?.totalItems ?? entries.length,
    hasMoreItems: pagination?.hasMoreItems ?? false,
    skipCount: pagination?.skipCount ?? skipCount,
  };
}
