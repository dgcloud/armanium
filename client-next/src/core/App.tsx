import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { useT } from './i18n';
import { LoginPage } from './pages/LoginPage';
import { BrowsePage, DocumentPage, SearchPage } from './pages/Placeholders';
import { Shell } from './shell/Shell';

export default function App() {
  const t = useT();
  const { status } = useAuth();

  if (status === 'restoring') {
    return <div className="loading-indicator" role="status">{t('loading')}</div>;
  }
  if (status === 'anonymous') {
    return <LoginPage />;
  }
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<BrowsePage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="document/:id" element={<DocumentPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
