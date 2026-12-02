import { useT } from '../i18n';
import { PageHeading } from './PageHeading';

function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <>
      <PageHeading>{title}</PageHeading>
      <p className="muted">{text}</p>
    </>
  );
}

export function SearchPage() {
  const t = useT();
  return <Placeholder title={t('searchTitle')} text={t('searchText')} />;
}
