import { useState, useEffect } from 'react';
import { GoogleLogin } from '@react-oauth/google';

export default function AuthLayout({
  title,
  subtitle,
  children,
  badge = 'Secure access',
  footerNote,
  showSocial = true,
  onGoogleSuccess,
  onGoogleError,
}) {
  // read saved theme so auth pages stay synced with the main workspace
  const [theme, setTheme] = useState(() => localStorage.getItem('erp_theme') || 'light');

  // push theme choice to <html> and storage whenever toggled
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('erp_theme', theme);
  }, [theme]);

  // wrap theme flip in a quick view transition fade when supported
  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    if (!document.startViewTransition) {
      setTheme(next);
      return;
    }
    document.startViewTransition(() => setTheme(next));
  };

  return (
    <div className="min-h-screen bg-[var(--page-ground)] text-[var(--text-primary)] flex items-center justify-center p-4 sm:p-6 relative">
      {/* floating 34px theme toggle matching the TopBar utility button */}
      <button
        type="button"
        onClick={handleToggleTheme}
        aria-label="Toggle color theme"
        title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        className="erp-btn-secondary w-[34px] !px-0 justify-center absolute top-4 right-4"
      >
        {theme === 'light' ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.65}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-[15px] h-[15px]"
          >
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.65}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-[15px] h-[15px]"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2M20 12h2m-15.66 6.34-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        )}
      </button>

      {/* main card with hard offset shadow mirroring the reference without blurry shadows */}
      <div className="erp-panel w-full max-w-[440px] p-6 sm:p-8 !border-[var(--inverse-ground)] shadow-[6px_6px_0_0_var(--inverse-ground)]">
        {/* Centered Title & Subtitle */}
        <div className="text-center mb-6">
          <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[13px] text-[var(--text-muted)] mt-1.5">{subtitle}</p>
          )}
        </div>

        {/* Dynamic Page Form Content */}
        {children}

        {/* Social Authentication Section */}
        {showSocial && (
          <div className="mt-6">
            {/* flex lines split evenly around the label without fragile absolute background masking */}
            <div className="flex items-center gap-3 mb-4">
              <div className="h-[1.5px] flex-1 bg-[var(--hairline)]" />
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] whitespace-nowrap">
                Or continue with
              </span>
              <div className="h-[1.5px] flex-1 bg-[var(--hairline)]" />
            </div>

            {/* clip the 400px Google iframe inside the exact rounded button box so mobile never overflows */}
            <div className="relative w-full h-[40px] rounded-[7px] overflow-hidden group cursor-pointer">
              {/* visual layer uses erp-btn-secondary; group-hover/focus-within mirror iframe interactions */}
              <div
                aria-hidden="true"
                className="erp-btn-secondary w-full h-[40px] justify-center gap-2.5 group-hover:bg-[var(--surface)] group-hover:border-[var(--inverse-ground)] group-focus-within:border-[var(--inverse-ground)] transition-colors"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </div>

              {/* real Google iframe sits invisibly on top so clicks still return id_token to /users/google */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.001]">
                <GoogleLogin
                  onSuccess={onGoogleSuccess}
                  onError={onGoogleError}
                  shape="rectangular"
                  theme={theme === 'dark' ? 'filled_black' : 'outline'}
                  size="large"
                  width="400"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
