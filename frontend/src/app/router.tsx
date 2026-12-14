import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AccountPageLoadingState } from '@/app/layout/AccountPageLayout';
import { MainLayout } from '@/app/layout/MainLayout';
import { routes } from '@/app/routes';
import { AuthRoute } from '@/features/auth/routes/AuthRoute';
import UrlShortenerPage from '@/features/urls/routes/UrlShortenerPage';

const SignInPage = lazy(() => import('@/features/auth/routes/SignInPage'));
const SignUpPage = lazy(() => import('@/features/auth/routes/SignUpPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/routes/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/routes/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/features/auth/routes/VerifyEmailPage'));
const GoogleCallbackPage = lazy(() => import('@/features/auth/routes/GoogleCallbackPage'));
const DashboardPage = lazy(() => import('@/features/account/routes/DashboardPage'));
const UserAccountPage = lazy(() => import('@/features/account/routes/UserAccountPage'));
const SecurityPage = lazy(() => import('@/features/account/routes/SecurityPage'));
const AbuseReportPage = lazy(() => import('@/features/urls/routes/AbuseReportPage'));
const NotFoundPage = lazy(() => import('@/features/urls/routes/NotFoundPage'));
const UserUrlMappingsPage = lazy(() => import('@/features/urls/routes/UserUrlMappingsPage'));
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

  return (
    <MainLayout>
      <div
        key={location.pathname}
        className={location.pathname === routes.home ? undefined : 'route-transition'}
      >
        <Suspense
          fallback={
            <p role="status" className="p-6 text-center">
              Loading page…
            </p>
          }
        >
          <Routes location={location}>
            <Route path={routes.home} element={<UrlShortenerPage />} />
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
        </Suspense>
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
