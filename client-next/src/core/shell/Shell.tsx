import { useLayoutEffect } from 'react';
import { Outlet, useLocation, useMatch } from 'react-router-dom';
import { ActionHost } from '../actions/ActionHost';
import { BrowseDetails, DocumentPanel } from '../browse/DetailsPanel';
import { useT } from '../i18n';
import { NavPanel } from '../nav/NavPanel';
import { NotificationProvider, NotificationRegion } from '../notifications';
import { PageFocusProvider } from '../pages/PageHeading';
import { SearchDetails } from '../search/SearchDetails';
import { SearchFacets } from '../search/SearchFacets';
import { Header } from './Header';
import { PANELS } from './panelSize';
import { UploadPanel } from '../upload/UploadPanel';
import { UploadProvider } from '../upload/UploadProvider';
import { SidePanel } from './SidePanel';

export function Shell() {
  const t = useT();
  const documentMatch = useMatch('/document/:id');
  const isDocument = documentMatch !== null;
  const browse = useMatch('/browse/:folderId');
  const isSearch = useMatch('/search') !== null;
  const rightSpec = isDocument ? PANELS.rightDoc : PANELS.right;
  // main scrolls on its own: a new page starts at its top (filters, sort and `?sel=` keep the path).
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.getElementById('main')?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <NotificationProvider>
    <UploadProvider>
    <ActionHost>
    <div className={isDocument ? 'shell shell-document' : 'shell'}>
      {/* <base href="/"> makes a plain #main link navigate to the site root, so focus manually. */}
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        {t('skipToContent')}
      </a>
      <Header />
      <div className="shell-body">
        {/* The document view is preview plus details (design/Dokumentvy.dc.html). */}
        {!isDocument && (
          <SidePanel spec={PANELS.left} title={t(isSearch ? 'panelRefine' : 'panelBrowse')}>
            {isSearch ? <SearchFacets /> : <NavPanel />}
          </SidePanel>
        )}
        <main id="main" tabIndex={-1}>
          <PageFocusProvider>
            <Outlet />
          </PageFocusProvider>
          {/* Sticks to the bottom of the main area, after the page, so it never hides the last row. */}
          <div className="dock">
            <UploadPanel />
            <NotificationRegion />
          </div>
        </main>
        <SidePanel key={rightSpec.id} spec={rightSpec} title={t('panelDetails')}>
          {browse ? (
            <BrowseDetails folderId={browse.params.folderId!} />
          ) : documentMatch ? (
            <DocumentPanel id={documentMatch.params.id!} />
          ) : isSearch ? (
            <SearchDetails />
          ) : (
            <p className="muted">{t('panelEmpty')}</p>
          )}
        </SidePanel>
      </div>
    </div>
    </ActionHost>
    </UploadProvider>
    </NotificationProvider>
  );
}
