import { Outlet, useMatch } from 'react-router-dom';
import { useT } from '../i18n';
import { Header } from './Header';
import { PANELS } from './panelSize';
import { SidePanel } from './SidePanel';

export function Shell() {
  const t = useT();
  const isDocument = useMatch('/document/:id') !== null;
  const rightSpec = isDocument ? PANELS.rightDoc : PANELS.right;

  return (
    <div className="shell">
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
        <SidePanel spec={PANELS.left} title={t('panelBrowse')}>
          <p className="muted">{t('panelEmpty')}</p>
        </SidePanel>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
        <SidePanel key={rightSpec.id} spec={rightSpec} title={t('panelDetails')}>
          <p className="muted">{t('panelEmpty')}</p>
        </SidePanel>
      </div>
    </div>
  );
}
