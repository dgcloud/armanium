import { useT } from '../i18n';

function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </>
  );
}

export function BrowsePage() {
  const t = useT();
  return <Placeholder title={t('browseTitle')} text={t('browseText')} />;
}

export function SearchPage() {
  const t = useT();
  return <Placeholder title={t('searchTitle')} text={t('searchText')} />;
}

export function DocumentPage() {
  const t = useT();
  return <Placeholder title={t('documentTitle')} text={t('documentText')} />;
}
