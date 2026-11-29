/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeadIntegrationInjector } from './components/HeadIntegrationInjector';
import { LayoutShell } from './components/LayoutShell';
import { AuthProvider } from './context/AuthContext';
import { AdsManagerPage } from './pages/AdsManagerPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CacheMediaSettingsPage } from './pages/CacheMediaSettingsPage';
import { ChatPage } from './pages/ChatPage';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage';
import { EditorPage } from './pages/EditorPage';
import { GalleryPage } from './pages/GalleryPage';
import { GuidePage } from './pages/GuidePage';
import { HeaderSettingsPage } from './pages/HeaderSettingsPage';
import { MailPage } from './pages/MailPage';
import { PasswordSettingsPage } from './pages/PasswordSettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { RolesPage } from './pages/RolesPage';
import { SiteSettingsPage } from './pages/SiteSettingsPage';
import { StaticPagesPage } from './pages/StaticPagesPage';
import { SwaggerDocsPage } from './pages/SwaggerDocsPage';
import { TableBuilderPage } from './pages/TableBuilderPage';
import { UsersPage } from './pages/UsersPage';
import type { RoutePath } from './types/editorial';

const VALID_ROUTES = new Set<RoutePath>([
  '/dashboard',
  '/dashboard/analytics',
  '/apps/chat',
  '/apps/mail',
  '/apps/editor',
  '/apps/pages',
  '/apps/tables',
  '/apps/ads',
  '/users',
  '/roles',
  '/profile',
  '/settings/profile',
  '/settings/password',
  '/settings/header',
  '/settings/general',
  '/settings/cache',
  '/profile/gallery',
  '/guide',
  '/docs',
]);

function resolveRouteFromLocation(): RoutePath {
  const path = window.location.pathname as RoutePath;
  if (VALID_ROUTES.has(path)) return path;
  return '/dashboard';
}

function AppRouter() {
  const [route, setRoute] = useState<RoutePath>(resolveRouteFromLocation);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: RoutePath) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <LayoutShell
      currentRoute={route}
      onNavigate={navigate}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode((d) => !d)}
    >
      {route === '/dashboard' && <DashboardOverviewPage onNavigate={navigate} />}
      {route === '/dashboard/analytics' && <AnalyticsPage />}
      {route === '/apps/chat' && <ChatPage />}
      {route === '/apps/mail' && <MailPage />}
      {route === '/apps/editor' && <EditorPage />}
      {route === '/apps/pages' && <StaticPagesPage />}
      {route === '/apps/tables' && <TableBuilderPage onNavigate={navigate} />}
      {route === '/apps/ads' && <AdsManagerPage onNavigate={navigate} />}
      {route === '/users' && <UsersPage />}
      {route === '/roles' && <RolesPage />}
      {route === '/profile' && <ProfilePage onNavigate={navigate} />}
      {route === '/settings/profile' && <ProfileSettingsPage />}
      {route === '/settings/password' && <PasswordSettingsPage />}
      {route === '/settings/header' && <HeaderSettingsPage onNavigate={navigate} />}
      {route === '/settings/general' && <SiteSettingsPage onNavigate={navigate} />}
      {route === '/settings/cache' && <CacheMediaSettingsPage />}
      {route === '/profile/gallery' && <GalleryPage />}
      {route === '/guide' && <GuidePage />}
      {route === '/docs' && <SwaggerDocsPage />}
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <HeadIntegrationInjector />
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
