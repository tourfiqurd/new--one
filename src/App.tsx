/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PortalProvider } from './context/PortalContext';
import { ThemeProvider } from './context/ThemeContext';
import {
  getDefaultTabPath,
  getRoleConfig,
  PORTAL_ROLES,
} from './data/rolesConfig';
import { DashboardLayout } from './layouts/DashboardLayout';
import { DashboardTabPage } from './pages/DashboardTabPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';

function ScrollToTopOnRouteChange() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RoleDefaultRedirect() {
  const { role } = useParams<{ role: string }>();
  const config = getRoleConfig(role);
  if (!config) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultTabPath(config.id)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <PortalProvider>
            <ScrollToTopOnRouteChange />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Nested role & tab dashboard routing */}
              <Route path="/dashboard" element={<Navigate to="/login" replace />} />
              <Route path="/dashboard/:role" element={<DashboardLayout />}>
                <Route index element={<RoleDefaultRedirect />} />
                <Route path=":tab" element={<DashboardTabPage />} />
              </Route>

              {/* Direct role path shortcuts */}
              {PORTAL_ROLES.map((role) => (
                <Route
                  key={role.id}
                  path={`/${role.id}/*`}
                  element={<Navigate to={getDefaultTabPath(role.id)} replace />}
                />
              ))}

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </PortalProvider>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
