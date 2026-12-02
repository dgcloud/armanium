import { lazy, Suspense, useState } from 'react';
import { contentUrl, renditionUrl } from '../api/content';
import type { AppNode } from '../api/nodes';
import { useRendition } from '../hooks/queries';
import { useT } from '../i18n';
import { previewPlan } from './previewPlan';
import { PreviewMessage } from './PreviewMessage';

// pdf.js is large; it loads only when a PDF is shown.
const PdfViewer = lazy(() => import('./PdfViewer'));

/** The document's preview, chosen by `previewPlan`. */
export function Preview({ node }: { node: AppNode }) {
  const t = useT();
  const plan = previewPlan(node);
  const rendition = useRendition(node.id, plan.rendition);
  const [imageFailed, setImageFailed] = useState<string | null>(null);
  const downloadUrl = contentUrl(node.id, true);
  const url = plan.rendition ? renditionUrl(node.id, plan.rendition) : contentUrl(node.id);

  // The same element type in the same place: the live region updates in place (preparing → result).
  if (rendition !== 'ready' || imageFailed === url) {
    return rendition === 'pending' ? (
      <PreviewMessage role="status" title={t('previewPreparing')} />
    ) : (
      <PreviewMessage role="status" title={t('previewUnavailable')} text={t('previewUnavailableText')} downloadUrl={downloadUrl} />
    );
  }
  if (plan.viewer === 'image') {
    return (
      <div className="preview-image">
        <img src={url} alt={node.title || node.name} onError={() => setImageFailed(url)} />
      </div>
    );
  }
  return (
    <Suspense fallback={<PreviewMessage role="status" title={t('pdfLoading')} />}>
      <PdfViewer key={url} url={url} downloadUrl={downloadUrl} />
    </Suspense>
  );
}
