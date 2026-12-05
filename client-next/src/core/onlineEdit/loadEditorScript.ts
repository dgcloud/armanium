/** The part of the document server's api.js this client uses. */
declare global {
  interface Window {
    DocsAPI?: { DocEditor: new (elementId: string, config: object) => { destroyEditor?: () => void } };
  }
}

const loading = new Map<string, Promise<void>>();

/** Loads the document server's script once; rejects when it cannot be fetched or does not define `DocsAPI.DocEditor`. */
export function loadEditorScript(src: string): Promise<void> {
  let result = loading.get(src);
  if (!result) {
    result = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => (window.DocsAPI?.DocEditor ? resolve() : reject(new Error('DocsAPI missing')));
      script.onerror = () => reject(new Error('The document editor script could not be loaded'));
      document.head.append(script);
    });
    // A failed load may be tried again (the page is reloaded, or the server was down for a moment).
    result.catch(() => loading.delete(src));
    loading.set(src, result);
  }
  return result;
}
