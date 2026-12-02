import { useState } from 'react';
import { readStored, writeStored } from '../storage';

/** useState that remembers its value in localStorage; `parse` turns the stored text (or null) into a valid value. */
export function usePersistedState<T extends string>(key: string, parse: (raw: string | null) => T) {
  const [value, setValue] = useState<T>(() => parse(readStored(key)));
  return [
    value,
    (next: T) => {
      writeStored(key, next);
      setValue(next);
    },
  ] as const;
}
