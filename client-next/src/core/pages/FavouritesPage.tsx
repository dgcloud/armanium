import { useT } from '../i18n';
import { FavouritesList } from '../nav/NavPanel';
import { PageHeading, useDocumentTitle } from './PageHeading';

/** `/favourites`: the Favourites destination of the mobile bottom navigation. */
export function FavouritesPage() {
  const t = useT();
  useDocumentTitle(t('navFavourites'));
  return (
    <div className="favourites-page">
      <PageHeading>{t('navFavourites')}</PageHeading>
      <FavouritesList />
    </div>
  );
}
