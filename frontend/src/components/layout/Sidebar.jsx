import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { isNormalUser, isWorker, isManager, isSuperUser } from '../../utils/Permissions';

// read cached user profile from localStorage to avoid redundant /users/me calls
function getStoredUser() {
  try {
    const storedUser = localStorage.getItem('user');
    return storedUser ? JSON.parse(storedUser) : null;
  } catch (error) {
    console.error('Failed to parse user from local storage:', error);
    return null;
  }
}

// map RBAC helper flags into a human-readable workspace badge
function getRoleLabel() {
  if (isSuperUser()) return 'Admin workspace';
  if (isManager()) return 'Manager workspace';
  if (isWorker()) return 'Worker workspace';
  return 'Pending role';
}

// Consistent 18px outline icon wrapper with 1.65px strokes
function NavIcon({ children, className = 'w-[18px] h-[18px] shrink-0' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.65}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}


export function Sidebar({ mobileOpen = false, onCloseMobile }) {
  const [user, setUser] = useState(getStoredUser);
  const location = useLocation();

  // re-open automatically when navigating to /analytic/* from quick links or dashboard
  const isAnalyticRoute = location.pathname.startsWith('/analytic');
  const [analyticOpen, setAnalyticOpen] = useState(isAnalyticRoute); 
  useEffect(() => {
    if (isAnalyticRoute) setAnalyticOpen(true);
  }, [isAnalyticRoute]);
  
  // re-open automatically if user navigates to /orderpred/* from quick links or dashboard
  const isPredRoute = location.pathname.startsWith('/orderpred');
  const [predOpen, setPredOpen] = useState(isPredRoute);
  useEffect(() => {
    if (isPredRoute) setPredOpen(true);
  }, [isPredRoute]);
  
  // Sync sidebar user info whenever profile updates
  useEffect(() => {
    const handleUserUpdate = () => setUser(getStoredUser());
    window.addEventListener('userUpdated', handleUserUpdate);
    return () => window.removeEventListener('userUpdated', handleUserUpdate);
  }, []);
  
  // Close mobile drawer when pressing Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, onCloseMobile]);

  const roleLabel = getRoleLabel();

  // active nav item reads --surface, --border-clear, and --text-primary from index.css
  const getSidebarLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[13.5px] leading-tight border-[1.5px] ${
      isActive
        ? 'bg-[var(--surface)] border-[var(--border-clear)] text-[var(--text-primary)] font-semibold'
        : 'border-transparent text-[var(--text-secondary)] font-medium hover:bg-[var(--surface)]/70 hover:text-[var(--text-primary)]'
    }`;

  // Shared sidebar layout rendered in both fixed desktop column and mobile slide-over drawer
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between px-3 py-4 select-none">
      <div className="space-y-5">
        {/* Top Brand Mark: --inverse-ground badge + --action-fill icon + SmartSense wordmark */}
        <Link
          to="/dashboard"
          onClick={() => onCloseMobile?.()}
          className="flex items-center gap-2.5 px-1.5 py-1 pb-5 border-b-[1.5px] border-[var(--hairline)]"
        >
          <div className="w-7 h-7 rounded-[7px] bg-[var(--inverse-ground)] text-[var(--action-fill)] flex items-center justify-center border-[1.5px] border-[var(--inverse-ground)]">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
          </div>
          <span className="text-[17px] font-bold tracking-[-0.4px] text-[var(--text-primary)]">
            SmartSense
          </span>
        </Link>

        {/* WORKSPACE Navigation Group (hidden until normal user is assigned a role) */}
        {!isNormalUser() && (
          <div className="space-y-1 ">
            <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Workspace
            </p>

            <NavLink to="/dashboard" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
              <NavIcon>
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </NavIcon>
              Overview
            </NavLink>

            <NavLink to="/products" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
              <NavIcon>
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </NavIcon>
              Products
            </NavLink>

            <NavLink to="/shelves" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
              <NavIcon>
                <path d="M3 6h18" />
                <path d="M3 12h18" />
                <path d="M3 18h18" />
                <path d="M5 4v16" />
                <path d="M19 4v16" />
              </NavIcon>
              Shelves
            </NavLink>

            <NavLink to="/sales" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
              <NavIcon>
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </NavIcon>
              Sales
            </NavLink>
          </div>
        )}

        {/* REPORTING Group (Manager & Superuser only) */}
        {!isNormalUser() && !isWorker() && (
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Reporting
            </p>

            <button
              type="button"
              onClick={() => setPredOpen((prev) => !prev)}
              aria-expanded={predOpen}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-[13.5px] leading-tight border-[1.5px] cursor-pointer ${
                isPredRoute && !predOpen
                  ? 'bg-[var(--surface)] border-[var(--border-clear)] text-[var(--text-primary)] font-semibold'
                  : 'border-transparent text-[var(--text-secondary)] font-medium hover:bg-[var(--surface)]/70 hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <NavIcon>
                  <path d="M3 3v18h18" />
                  <path d="m19 9-5 5-4-4-3 3" />
                </NavIcon>
                <span className="truncate">Forecasting</span>
              </span>
              <NavIcon
                className={`w-[14px] h-[14px] shrink-0 text-[var(--text-muted)] transition-transform ${
                  predOpen ? 'rotate-180' : ''
                }`}
              >
                <path d="m6 9 6 6 6-6" />
              </NavIcon>
            </button>

            {predOpen && (
              <div className="ml-4 pl-2.5 border-l-[1.5px] border-[var(--hairline)] space-y-1">
                <NavLink
                  to="/orderpred/forecast"
                  onClick={() => onCloseMobile?.()}
                  className={getSidebarLinkClass}
                >
                  Demand Forecast
                </NavLink>

                <NavLink
                  to="/orderpred/history"
                  onClick={() => onCloseMobile?.()}
                  className={getSidebarLinkClass}
                >
                  Prediction logs
                </NavLink>
              </div>
            )}

            <NavLink to="/spoilage" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
              <NavIcon>
                <path d="M12 9v4" />
                <path d="M12 17h.01" />
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
              </NavIcon>
              Spoilage check
            </NavLink>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setAnalyticOpen((prev) => !prev)}
                aria-expanded={analyticOpen}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-[13.5px] leading-tight border-[1.5px] cursor-pointer ${
                  isAnalyticRoute && !analyticOpen
                    ? 'bg-[var(--surface)] border-[var(--border-clear)] text-[var(--text-primary)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] font-medium hover:bg-[var(--surface)]/70 hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <NavIcon>
                    <path d="M3 3v18h18" />
                    <path d="M7 16v-5" />
                    <path d="M12 16V8" />
                    <path d="M17 16v-3" />
                  </NavIcon>
                  <span className="truncate">Analytics</span>
                </span>
                <NavIcon
                  className={`w-[14px] h-[14px] shrink-0 text-[var(--text-muted)] transition-transform ${
                    analyticOpen ? 'rotate-180' : ''
                  }`}
                >
                  <path d="m6 9 6 6 6-6" />
                </NavIcon>
              </button>

              {analyticOpen && (
                <div className="ml-4 pl-2.5 border-l-[1.5px] border-[var(--hairline)] space-y-1">
                  <NavLink
                    to="/analytic/financial"
                    onClick={() => onCloseMobile?.()}
                    className={getSidebarLinkClass}
                  >
                    Financial Overview
                  </NavLink>

                  <NavLink
                    to="/analytic/inventory-health"
                    onClick={() => onCloseMobile?.()}
                    className={getSidebarLinkClass}
                  >
                    Inventory health
                  </NavLink>

                  <NavLink
                    to="/analytic/sales-perf"
                    onClick={() => onCloseMobile?.()}
                    className={getSidebarLinkClass}
                  >
                    Sales performance
                  </NavLink>

                  <NavLink
                    to="/analytic/product-segment"
                    onClick={() => onCloseMobile?.()}
                    className={getSidebarLinkClass}
                  >
                    Product Segmentation
                  </NavLink>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ACCESS CONTROL Group (Manager & Superuser only) */}
        {!isNormalUser() && !isWorker() && (
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Access Control
            </p>

            {/* Route to user accounts list & role assignment */}
            <NavLink
              to="/manager/users"
              onClick={() => onCloseMobile?.()}
              className={getSidebarLinkClass}
            >
              <NavIcon>
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
              </NavIcon>
              Users
            </NavLink>

            {/* Route to core roles & custom team permissions */}
            <NavLink
              to="/manager/roles"
              onClick={() => onCloseMobile?.()}
              className={getSidebarLinkClass}
            >
              <NavIcon>
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </NavIcon>
              Roles &amp; teams
            </NavLink>
          </div>
        )}
      </div>

      {/* Bottom Utility & User Identity */}
      <div className="space-y-2 pt-4 border-t-[1.5px] border-[var(--hairline)]">
        {!isNormalUser() && !isWorker() && (
          <NavLink to="/scheduler" onClick={() => onCloseMobile?.()} className={getSidebarLinkClass}>
            <NavIcon>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4" />
              <path d="M8 2v4" />
              <path d="M3 10h18" />
            </NavIcon>
            Task scheduler
          </NavLink>
        )}

        <Link
          to="/profile"
          onClick={() => onCloseMobile?.()}
          className="flex items-center gap-2.5 px-2 py-2 rounded-[9px] hover:bg-[var(--surface)]"
        >
          <div className="w-7 h-7 rounded-full bg-[var(--inverse-ground)] text-[var(--inverse-text)] text-[11px] font-semibold flex items-center justify-center uppercase shrink-0">
            {user?.username ? user.username.charAt(0) : 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate leading-tight">
              {user?.username || 'User'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate leading-tight mt-0.5">
              {user?.email || roleLabel}
            </p>
          </div>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Fixed Desktop Sidebar reading --page-ground from index.css */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:block lg:w-[182px] xl:w-[208px] 2xl:w-[236px] shrink-0 bg-[var(--page-ground)]"
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Slide-Over Drawer (<= 900px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[var(--inverse-ground)]/40"
            onClick={() => onCloseMobile?.()}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative w-[240px] max-w-[80vw] h-full bg-[var(--page-ground)] border-r-[1.5px] border-[var(--border-clear)] z-10"
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}
    </>
  );
}
