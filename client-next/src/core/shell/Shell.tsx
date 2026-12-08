import { useLayoutEffect } from 'react';
import { Outlet, useLocation, useMatch } from 'react-router-dom';
import { ActionHost } from '../actions/ActionHost';
import { BrowseDetails, DocumentPanel, requestEditDetails } from '../browse/DetailsPanel';
import { clearEditRequest, currentDraft, editRequested } from '../forms/draft';
import { useT } from '../i18n';
import { NavPanel } from '../nav/NavPanel';
import { NotificationProvider, NotificationRegion } from '../notifications';
import { PageFocusProvider } from '../pages/PageHeading';
import { CommandPalette } from '../palette/CommandPalette';
import { SearchDetails } from '../search/SearchDetails';
import { SearchFacets } from '../search/SearchFacets';
import { Header } from './Header';
import { BottomNav } from './MobileNav';
import { MOBILE_QUERY, useIsMobile } from '../hooks/useIsMobile';
import { useNode } from '../hooks/queries';
import { DocumentBar } from '../pages/DocumentBar';
import { PANELS } from './panelSize';
import { UploadPanel, UploadStarted } from '../upload/UploadPanel';
import { UploadProvider } from '../upload/UploadProvider';
import { SidePanel } from './SidePanel';

// Crossing the breakpoint with unsaved properties: the details in the new layout open on the Properties tab, where
// the form takes them over (not on Versions or Comments, where the form and its guard would be out of sight). Made
// when the module loads, before any component's media query list (lists report a change in the order they were
// made), so the tab is set before the new layout renders.
const layout = window.matchMedia(MOBILE_QUERY);
layout.addEventListener('change', () => {
  const nodeId = currentDraft()?.nodeId;
  if (!nodeId) return;
  const asked = editRequested(nodeId);
  requestEditDetails(nodeId);
  if (!asked) clearEditRequest(nodeId); // the tab only: the form opens because it takes over the draft
});

export function Shell() {
  const t = useT();
  const documentMatch = useMatch('/document/:id');
  const isDocument = documentMatch !== null;
  const browse = useMatch('/browse/:folderId');
  const isSearch = useMatch('/search') !== null;
  const rightSpec = isDocument ? PANELS.rightDoc : PANELS.right;
  // On a phone the navigation is in the drawer and details open in a sheet.
  const mobile = useIsMobile();
  const panels = !mobile;
  const documentNode = useNode(mobile ? documentMatch?.params.id : undefined);
  // main scrolls on its own: a new page starts at its top (filters, sort and `?sel=` keep the path).
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.getElementById('main')?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <NotificationProvider>
    <UploadProvider>
    <ActionHost>
    <CommandPalette>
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
        {panels && !isDocument && (
          <SidePanel spec={PANELS.left} title={t(isSearch ? 'panelRefine' : 'panelBrowse')} region={isSearch}>
            {isSearch ? <SearchFacets /> : <NavPanel />}
          </SidePanel>
        )}
        <main id="main" tabIndex={-1}>
          <PageFocusProvider>
            <Outlet />
          </PageFocusProvider>
          {/* Sticks to the bottom of the main area, after the page, so it never hides the last row. */}
          <div className="dock">
            <UploadStarted />
            <UploadPanel />
            <NotificationRegion />
          </div>
        </main>
        {panels && (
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
        )}
      </div>
      {/* The document page's own bar replaces the bottom navigation, leaving the preview the most room. */}
      {mobile &&
        (!isDocument ? (
          <BottomNav />
        ) : documentNode.data && !documentNode.data.isFolder ? (
          <DocumentBar node={documentNode.data} />
        ) : (
          !documentNode.isPending && <BottomNav />
        ))}
    </div>
    </CommandPalette>
    </ActionHost>
    </UploadProvider>
    </NotificationProvider>
  );
}
