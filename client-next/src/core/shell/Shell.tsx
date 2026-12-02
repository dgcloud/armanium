import { Outlet, useMatch } from 'react-router-dom';
import { BrowseDetails, DocumentPanel } from '../browse/DetailsPanel';
import { useT } from '../i18n';
import { NavPanel } from '../nav/NavPanel';
import { PageFocusProvider } from '../pages/PageHeading';
import { Header } from './Header';
import { PANELS } from './panelSize';
import { SidePanel } from './SidePanel';

export function Shell() {
  const t = useT();
  const documentMatch = useMatch('/document/:id');
  const isDocument = documentMatch !== null;
  const browse = useMatch('/browse/:folderId');
  const rightSpec = isDocument ? PANELS.rightDoc : PANELS.right;

  return (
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
          <SidePanel spec={PANELS.left} title={t('panelBrowse')}>
            <NavPanel />
          </SidePanel>
        )}
        <main id="main" tabIndex={-1}>
          <PageFocusProvider>
            <Outlet />
          </PageFocusProvider>
        </main>
        <SidePanel key={rightSpec.id} spec={rightSpec} title={t('panelDetails')}>
          {browse ? (
            <BrowseDetails folderId={browse.params.folderId!} />
          ) : documentMatch ? (
            <DocumentPanel id={documentMatch.params.id!} />
          ) : (
            <p className="muted">{t('panelEmpty')}</p>
          )}
        </SidePanel>
      </div>
    </div>
  );
}
