import { AspectsApi, TypesApi, type Property } from '@alfresco/js-api';
import { getApi, httpStatus } from './client';

export type { Property as PropertyDefinition };

/**
 * A type or aspect of the content model as `GET /types/{id}` and `GET /aspects/{id}` describe it
 * (checked on ACS 26.1): `properties` include the inherited ones, titles follow Accept-Language.
 */
export interface ClassDefinition {
  id: string;
  title: string;
  parentId: string | null;
  properties: Property[];
  /** Aspects every node of the type has (inherited ones included); the repository keeps them. */
  mandatoryAspects: string[];
}

/** The type or aspect, or null when the repository does not know it (404). */
export async function getClassDefinition(kind: 'type' | 'aspect', id: string): Promise<ClassDefinition | null> {
  try {
    const res = kind === 'type' ? await new TypesApi(getApi()).getType(id) : await new AspectsApi(getApi()).getAspect(id);
    const { title, parentId, properties, mandatoryAspects } = res.entry;
    return { id, title: title ?? '', parentId: parentId ?? null, properties: properties ?? [], mandatoryAspects: mandatoryAspects ?? [] };
  } catch (error) {
    if (httpStatus(error) === 404) return null;
    throw error;
  }
}
