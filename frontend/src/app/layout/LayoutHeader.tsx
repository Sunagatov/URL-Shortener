import { Link } from 'react-router-dom';
import { FaChevronDown, FaLink, FaMoon, FaSignOutAlt, FaSun } from 'react-icons/fa';
import { routes } from '@/app/routes';
import { accountNavigationItems } from '@/features/account/config/navigation';
import type { User } from '@/shared/auth/types';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { CoffeeSupportLink } from '@/app/layout/CoffeeSupportLink';

interface LayoutHeaderProps {
  isAuthenticated: boolean;
  isSignInRoute: boolean;
  isSignUpRoute: boolean;
  isUserMenuOpen: boolean;
  pathname: string;
  user: User | null;
  onLogout: () => void;
  onToggleUserMenu: () => void;
  onCloseUserMenu: () => void;
}

export const LayoutHeader = ({
  isAuthenticated,
  isSignInRoute,
  isSignUpRoute,
  isUserMenuOpen,
  pathname,
  user,
  onLogout,
  onToggleUserMenu,
  onCloseUserMenu,
}: LayoutHeaderProps) => {
  const initials = user
    ? `${user.firstName?.charAt(0) ?? ''}${user.lastName?.charAt(0) ?? ''}`.toUpperCase() || 'U'
    : 'U';
  const firstName = user?.firstName?.trim() || null;
  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
    : 'Account';

  return (
    <header className="fixed z-[60] w-full border-b border-[color:var(--border)] bg-[rgba(var(--bg-base-rgb),0.82)] text-[color:var(--text-primary)] backdrop-blur-xl">
      <div className="container mx-auto flex min-h-[72px] items-center justify-between gap-3 px-4">
        <Link
          to={routes.home}
          className="flex min-w-0 items-center gap-2 text-lg font-bold transition-opacity duration-200 hover:opacity-80 md:text-2xl"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[color:var(--accent-border)] bg-[var(--accent-glow)] backdrop-blur-sm md:h-10 md:w-10">
            <FaLink className="h-4 w-4 text-[color:var(--accent)]" />
          </div>
          <span
            className="max-w-[145px] truncate bg-gradient-to-r from-[var(--accent)] to-[var(--text-primary)] bg-clip-text font-bold tracking-tight text-transparent sm:max-w-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Shorty URL
          </span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-2 md:gap-3">
          <CoffeeSupportLink compact />
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          {isAuthenticated ? (
            <div className="relative">
              <button
                type="button"
                onClick={onToggleUserMenu}
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border-strong)] bg-[var(--surface-hover)] transition duration-200 hover:border-[color:var(--accent-border)] hover:bg-[var(--surface-hover)] md:h-auto md:w-auto md:gap-2 md:px-3 md:py-2"
                aria-label="Open account menu"
                aria-expanded={isUserMenuOpen}
                aria-controls="account-menu"
              >
                <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl border border-[color:var(--avatar-border)] bg-[var(--avatar-bg)]">
                  <span
                    className="text-xs font-bold text-[color:var(--avatar-text)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {initials}
                  </span>
                </div>
                {firstName ? (
                  <span className="hidden text-sm font-medium md:inline">Hi, {firstName}</span>
                ) : (
                  <span className="hidden text-sm font-medium md:inline">Account</span>
                )}
                <FaChevronDown
                  className={`hidden h-3 w-3 transition-transform duration-200 md:block ${isUserMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {/* Backdrop */}
              {isUserMenuOpen && (
                <div className="fixed inset-0 z-[70]" aria-hidden onClick={onCloseUserMenu} />
              )}

              <div
                id="account-menu"
                inert={!isUserMenuOpen}
                className={`fixed right-4 top-[84px] z-[71] w-[min(calc(100vw-2rem),28rem)] origin-top-right rounded-[24px] border border-[color:var(--border)] bg-[color:var(--surface-overlay)] py-2 shadow-[0_24px_50px_rgba(4,10,24,0.42)] backdrop-blur-xl transition-all duration-200 md:absolute md:right-0 md:top-auto md:mt-2 md:w-64 ${
                  isUserMenuOpen
                    ? 'pointer-events-auto scale-100 opacity-100'
                    : 'pointer-events-none scale-95 opacity-0'
                }`}
              >
                <div className="border-b border-[color:var(--border)] px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-[color:var(--avatar-border)] bg-[var(--avatar-bg)]">
                      <span
                        className="text-sm font-bold text-[color:var(--avatar-text)]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {initials}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight text-[color:var(--text-primary)]">
                        {displayName}
                      </p>
                      {user?.email && displayName !== user.email && (
                        <p className="mt-0.5 truncate text-xs text-[color:var(--text-muted)]">
                          {user.email}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="py-1.5">
                  {accountNavigationItems.map(item => {
                    const Icon = item.icon;
                    const active = pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={onCloseUserMenu}
                        aria-label={`Open ${item.label} page`}
                        className={`relative flex items-center space-x-3 px-4 py-2.5 transition-colors duration-200 ${
                          active
                            ? 'bg-[var(--sidebar-active-bg)] text-[color:var(--text-primary)]'
                            : 'text-[color:var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[color:var(--text-primary)]'
                        }`}
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-[var(--accent)]" />
                        )}
                        <Icon
                          className={`h-3.5 w-3.5 ${active ? 'text-[color:var(--accent)]' : ''}`}
                        />
                        <span className="text-sm font-medium">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
                <div className="border-t border-[color:var(--border)] pt-1.5">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="flex w-full items-center space-x-3 px-4 py-2.5 text-[color:var(--danger-text)] transition-colors duration-200 hover:bg-[var(--danger-hover-bg)] hover:text-[color:var(--danger-text)]"
                  >
                    <FaSignOutAlt className="h-3.5 w-3.5" />
                    <span className="text-sm font-medium">Sign Out All Devices</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center space-x-3">
              <Link
                to={isSignInRoute ? routes.signUp : routes.signIn}
                className="inline-flex items-center justify-center rounded-2xl border border-[color:var(--accent-border)] bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-strong)_100%)] px-4 py-2.5 text-sm font-semibold text-[color:var(--text-on-accent)] transition duration-200 hover:-translate-y-0.5 sm:px-5"
              >
                {isSignInRoute ? 'Sign Up' : 'Sign In'}
              </Link>
              {!isSignUpRoute && !isSignInRoute && (
                <Link
                  to={routes.signUp}
                  className="hidden text-sm font-medium text-[color:var(--text-secondary)] transition-colors duration-200 hover:text-[color:var(--text-primary)] md:inline"
                >
                  Sign Up
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border-strong)] bg-[var(--surface-soft)] transition duration-200 hover:border-[color:var(--accent-border)] hover:bg-[var(--surface-hover)]"
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    >
      {theme === 'dark' ? (
        <FaSun className="h-4 w-4 text-amber-400" />
      ) : (
        <FaMoon className="h-4 w-4 text-slate-500" />
      )}
    </button>
  );
}
