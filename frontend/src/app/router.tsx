import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AccountPageLoadingState } from '@/app/layout/AccountPageLayout';
import { MainLayout } from '@/app/layout/MainLayout';
import { useAuth } from '@/shared/auth/useAuth';
import { routes } from '@/app/routes';
import { AuthRoute } from '@/features/auth/routes/AuthRoute';
import SignInPage from '@/features/auth/routes/SignInPage';
import SignUpPage from '@/features/auth/routes/SignUpPage';
import ForgotPasswordPage from '@/features/auth/routes/ForgotPasswordPage';
import ResetPasswordPage from '@/features/auth/routes/ResetPasswordPage';
import VerifyEmailPage from '@/features/auth/routes/VerifyEmailPage';
import GoogleCallbackPage from '@/features/auth/routes/GoogleCallbackPage';
import DashboardPage from '@/features/account/routes/DashboardPage';
import UserAccountPage from '@/features/account/routes/UserAccountPage';
import SecurityPage from '@/features/account/routes/SecurityPage';
import UrlShortenerPage from '@/features/urls/routes/UrlShortenerPage';
import AbuseReportPage from '@/features/urls/routes/AbuseReportPage';
import NotFoundPage from '@/features/urls/routes/NotFoundPage';
import UserUrlMappingsPage from '@/features/urls/routes/UserUrlMappingsPage';

const UrlMappingDetailsPage = lazy(() => import('@/app/routes/UrlMappingDetailsPage'));
const AccountAnalyticsPage = lazy(() => import('@/features/analytics/routes/AccountAnalyticsPage'));

const guestRoutes = [
  { path: routes.signIn, element: <SignInPage /> },
  { path: routes.signUp, element: <SignUpPage /> },
  { path: routes.verifyEmail, element: <VerifyEmailPage /> },
] as const;

const protectedRoutes = [
  { path: routes.dashboard, element: <DashboardPage /> },
  {
    path: routes.analytics,
    element: (
      <Suspense fallback={<AccountPageLoadingState message="Loading analytics…" />}>
        <AccountAnalyticsPage />
      </Suspense>
    ),
  },
  { path: routes.profile, element: <UserAccountPage /> },
  { path: routes.security, element: <SecurityPage /> },
  { path: routes.urlMappings, element: <UserUrlMappingsPage /> },
  {
    path: routes.urlDetails(':urlHash'),
    element: (
      <Suspense fallback={<AccountPageLoadingState message="Loading URL details…" />}>
        <UrlMappingDetailsPage />
      </Suspense>
    ),
  },
] as const;

function AppRoutes() {
  const location = useLocation();
  const { sessionVersion } = useAuth();

  return (
    <MainLayout>
      <div key={location.pathname} className="route-transition">
        <Routes location={location}>
          <Route path={routes.home} element={<UrlShortenerPage key={sessionVersion} />} />
          <Route path={routes.abuse} element={<AbuseReportPage />} />
          <Route path={routes.googleCallback} element={<GoogleCallbackPage />} />
          <Route path={routes.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={routes.resetPassword} element={<ResetPasswordPage />} />
          {guestRoutes.map(({ path, element }) => (
            <Route
              key={path}
              path={path}
              element={<AuthRoute access="guest">{element}</AuthRoute>}
            />
          ))}
          <Route
            path={routes.account}
            element={
              <AuthRoute access="protected">
                <Navigate to={routes.dashboard} replace />
              </AuthRoute>
            }
          />
          {protectedRoutes.map(({ path, element }) => (
            <Route
              key={path}
              path={path}
              element={<AuthRoute access="protected">{element}</AuthRoute>}
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </MainLayout>
  );
}

const AppRouter = () => {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
};

export default AppRouter;
