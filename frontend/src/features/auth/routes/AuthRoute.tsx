import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { routes } from '@/app/routes';
import { getAuthDestination } from '@/features/auth/lib/authRouting';
import { useAuth } from '@/shared/auth/useAuth';

interface AuthRouteProps {
  access: 'guest' | 'protected';
  children: React.ReactNode;
}

export const AuthRoute: React.FC<AuthRouteProps> = ({ access, children }) => {
  const { isAuthenticated, sessionVersion } = useAuth();
  const [openedWhileSignedOut] = useState(!isAuthenticated);
  const location = useLocation();

  if (access === 'protected' && !isAuthenticated) {
    return <Navigate to={routes.signIn} state={{ from: location }} replace />;
  }

  if (access === 'guest' && isAuthenticated) {
    const verificationDestination = (location.state as { destination?: string } | null)
      ?.destination;
    const completedAuthDestination =
      location.pathname === routes.verifyEmail
        ? (verificationDestination ?? routes.dashboard)
        : routes.home;
    const destination = getAuthDestination(
      location.state,
      openedWhileSignedOut ? completedAuthDestination : routes.dashboard
    );

    return <Navigate to={destination} replace />;
  }

  return (
    <React.Fragment key={access === 'protected' ? sessionVersion : undefined}>
      {children}
    </React.Fragment>
  );
};
