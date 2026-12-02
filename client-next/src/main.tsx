import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './core/styles/app.css';
import App from './core/App';
import { AuthProvider } from './core/auth/AuthContext';
import { loadConfig } from './core/config/config';
import { I18nProvider } from './core/i18n';
import { applyTheme } from './core/theme/applyTheme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

// The base path comes from <base href> in index.html ("/" or e.g. "/client/").
const basename = new URL(document.baseURI).pathname.replace(/\/$/, '') || '/';

// Load config before rendering so theme, name and languages are right from the first paint.
loadConfig().then((config) => {
  applyTheme(config.theme);
  document.title = config.appName;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={basename}>
          <I18nProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </I18nProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
});
