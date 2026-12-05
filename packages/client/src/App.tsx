import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './store/auth';
import { Layout } from './components/Layout';
import { Loading } from './components/pixel';
import { LandingPage } from './screens/Landing';
import { LoginPage, RegisterPage } from './screens/Auth';
import { LobbyPage } from './screens/Lobby';
import { GamesPage, GameDetailsPage } from './screens/Games';
import { CreateRoomPage, JoinRoomPage } from './screens/RoomForms';
import { ProfilePage } from './screens/Profile';
import { FriendsPage } from './screens/Friends';
import { SettingsPage } from './screens/Settings';
import { HistoryPage } from './screens/History';
import { ResultsPage } from './screens/Results';
import { NotFoundPage } from './screens/NotFound';
import { LibraryPage } from './screens/Library';
import { useT } from './i18n';

// The room screen pulls in Phaser, so it is code-split.
const RoomPage = lazy(() => import('./screens/Room'));

function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAuth((s) => s.status);
  const loc = useLocation();
  const t = useT();
  if (status === 'loading') return <Loading text={t('Waking up the party...')} />;
  if (status === 'anon') return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

export function App() {
  const init = useAuth((s) => s.init);
  const t = useT();
  useEffect(() => {
    void init();
  }, [init]);

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/games/:gameId" element={<GameDetailsPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/library/:gameId" element={<LibraryPage />} />
        <Route
          path="/lobby"
          element={
            <RequireAuth>
              <LobbyPage />
            </RequireAuth>
          }
        />
        <Route
          path="/create"
          element={
            <RequireAuth>
              <CreateRoomPage />
            </RequireAuth>
          }
        />
        <Route
          path="/join"
          element={
            <RequireAuth>
              <JoinRoomPage />
            </RequireAuth>
          }
        />
        <Route
          path="/join/:code"
          element={
            <RequireAuth>
              <JoinRoomPage />
            </RequireAuth>
          }
        />
        <Route
          path="/room/:code"
          element={
            <RequireAuth>
              <Suspense fallback={<Loading text={t('Setting up the table...')} />}>
                <RoomPage />
              </Suspense>
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/:id"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/friends"
          element={
            <RequireAuth>
              <FriendsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/history"
          element={
            <RequireAuth>
              <HistoryPage />
            </RequireAuth>
          }
        />
        <Route
          path="/results"
          element={
            <RequireAuth>
              <ResultsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/results/:matchId"
          element={
            <RequireAuth>
              <ResultsPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
