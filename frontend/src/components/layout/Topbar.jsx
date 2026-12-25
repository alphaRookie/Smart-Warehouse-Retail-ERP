import { useState, useRef, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import { isNormalUser, isWorker } from '../../utils/Permissions';
import AutoClose from '../customs/AutoClose';

// Map URL paths to clean breadcrumb titles in the top utility bar
const ROUTE_LABELS = {
  '/dashboard': 'Overview',
  '/products': 'Products',
  '/shelves': 'Shelves',
  '/sales': 'Sales',
  '/orderpred/forecast': 'Demand forecast',
  '/orderpred/history': 'Prediction logs',
  '/spoilage': 'Spoilage check',
  '/notification': 'Notifications',
  '/profile': 'Profile',
  '/scheduler': 'Task scheduler',
  '/analytic/financial': 'Financial analytics',
  '/analytic/sales-perf': 'Sales performance',
  '/analytic/inventory-health': 'Inventory health',
  '/analytic/product-segment': 'Product Segmentation',
  
  '/manager/roles': 'Roles & teams',
  '/manager/users': 'Users',
};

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

export function TopBar({ onOpenMobile }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [openMessage, setOpenMessage] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [quickSearch, setQuickSearch] = useState('');
  const [user, setUser] = useState(getStoredUser);

  // persist light/dark choice in localStorage and flip data-theme on <html>
  const [theme, setTheme] = useState(() => localStorage.getItem('erp_theme') || 'light');

  const navigate = useNavigate();
  const location = useLocation();
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const searchInputRef = useRef(null);

  // let useEffect handle DOM attribute + erp_theme storage so clicks and loads stay in sync
  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    const apply = () => setTheme(next);

    // fallback to instant switch on browsers without View Transitions
    if (!document.startViewTransition) {
      apply();
      return;
    }

    document.startViewTransition(apply);
  };

  // Sync [data-theme] attribute on root <html> whenever theme state changes
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('erp_theme', theme);
  }, [theme]);

  const fetchInitialData = async () => {
    if (isNormalUser()) return; // Skip API call until user has a role assigned
    try {
      const notifRes = await API.get('/inventory/notification');
      setNotifications(notifRes.data);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    }
  };

  useEffect(() => {
    const handleUserUpdate = () => setUser(getStoredUser());
    fetchInitialData();

    window.addEventListener('refreshHeader', fetchInitialData);
    window.addEventListener('userUpdated', handleUserUpdate);

    return () => {
      window.removeEventListener('refreshHeader', fetchInitialData);
      window.removeEventListener('userUpdated', handleUserUpdate);
    };
  }, []);

  // '/' focuses quick search when not typing in an input (Escape is handled by AutoClose)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      await API.patch(`/inventory/notification/${id}`);
      // Update only clicked notification in state without re-fetching whole list
      setNotifications((notifs) =>
        notifs.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch (err) {
      console.error('Failed to mark as read:', err);
    }
  };

  const handleLogout = async () => {
    try {
      await API.post('/users/logout', { refresh: localStorage.getItem('refresh_token') });
    } catch (err) {
      console.error(err);
    } finally {
      // Clear local session even if backend token already expired
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
      navigate('/');
      toast.success('Successfully logged out');
    }
  };

  // Navigate to Products or Sales with search query when pressing Enter
  const handleQuickSearchSubmit = (e) => {
    e.preventDefault();
    const term = quickSearch.trim();
    if (!term) return;
    const target = location.pathname.startsWith('/sales') ? '/sales' : '/products';
    navigate(`${target}?search=${encodeURIComponent(term)}`);
  };

  // Derive breadcrumb label from current route path
  const currentPageLabel =
    ROUTE_LABELS[location.pathname] ||
    (location.pathname.startsWith('/products/')
      ? 'Product detail'
      : location.pathname.startsWith('/shelves/')
      ? 'Shelf detail'
      : location.pathname.startsWith('/sales/')
      ? 'Sale detail'
      : location.pathname.startsWith('/spoilage/')
      ? 'Alert detail'
      : 'Overview');

  return (
    <header className="h-[58px] px-4 lg:px-6 border-b-[1.5px] border-[var(--border-clear)] bg-[var(--workspace-bg)] flex items-center justify-between gap-3 shrink-0">
      {/* Left: Mobile Drawer Button + Breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] bg-[var(--surface)] border-[1.5px] border-[var(--border-clear)] text-[12px] font-semibold text-[var(--text-primary)]"
        >
          <NavIcon className="w-[15px] h-[15px]">
            <path d="M4 6h16" />
            <path d="M4 12h16" />
            <path d="M4 18h16" />
          </NavIcon>
          Menu
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px] truncate">
          <span className="text-[var(--text-muted)] font-medium hidden sm:inline">Workspace</span>
          <span className="text-[var(--text-muted)] hidden sm:inline">&gt;</span>
          <span className="font-semibold text-[var(--text-primary)] truncate">{currentPageLabel}</span>
        </nav>
      </div>

      {/* Right: Global Quick Search + Theme Toggle + Notifications + User Avatar */}
      <div className="flex items-center gap-2.5">
        {!isNormalUser() && (
          <form onSubmit={handleQuickSearchSubmit} className="hidden sm:flex items-center relative">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.65}
              stroke="currentColor"
              className="w-[15px] h-[15px] text-[var(--text-muted)] absolute left-2.5 pointer-events-none"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Search products or sales..."
              aria-label="Quick search"
              className="erp-input w-48 xl:w-60 !pl-8 !pr-7 text-[12.5px] placeholder:text-[var(--text-muted)]"
            />
            <kbd className="absolute right-2 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] bg-[var(--workspace-bg)] border border-[var(--border-clear)] rounded">
              /
            </kbd>
          </form>
        )}

        {/* one-click light/dark theme toggle using the same 34px utility button style */}
        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label="Toggle color theme"
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="erp-btn-secondary w-[34px] !px-0 justify-center relative"
        >
          {theme === 'light' ? (
            <NavIcon className="w-[15px] h-[15px]">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </NavIcon>
          ) : (
            <NavIcon className="w-[15px] h-[15px]">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2M20 12h2m-15.66 6.34-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </NavIcon>
          )}
        </button>

        {/* Notifications Bell + Popover */}
        {!isNormalUser() && (
          <AutoClose
            open={openMessage}
            onClose={() => setOpenMessage(false)}
            className="relative"
          >
            <button
              type="button"
              aria-label="Notifications"
              aria-expanded={openMessage}
              onClick={() => setOpenMessage((prev) => !prev)}
              className="erp-btn-secondary w-[34px] !px-0 justify-center relative"
            >
              <NavIcon className="w-[16px] h-[16px]">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </NavIcon>
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--action-fill)] border-[1.5px] border-[var(--inverse-ground)] text-[var(--action-label)] text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {openMessage && (
              <div className="erp-panel !rounded-[12px] absolute right-0 mt-2 w-[352px] max-w-[92vw] shadow-lg p-3.5 flex flex-col z-30">
                <div className="flex items-center justify-between border-b-[1.5px] border-[var(--hairline)] pb-2 mb-2.5">
                  <p className="font-semibold text-[13px] text-[var(--text-primary)]">Notifications</p>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-semibold text-[var(--action-label)] bg-[var(--action-fill)] border border-[var(--inverse-ground)] px-2 py-0.5 rounded-full tabular-nums">
                      {unreadCount} unread
                    </span>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto flex flex-col gap-2 mb-2.5 pr-0.5">
                  {notifications.length === 0 ? (
                    <p className="text-[12px] text-[var(--text-muted)] text-center py-6">
                      No notifications found.
                    </p>
                  ) : (
                    notifications.slice(0, 5).map((n) => (
                      <div
                        key={n.id}
                        className={`text-xs p-2.5 rounded-[10px] border-[1.5px] flex items-center justify-between gap-2.5 ${
                          n.is_read
                            ? 'bg-[var(--workspace-bg)] text-[var(--text-muted)] border-[var(--hairline)]'
                            : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-clear)]'
                        }`}
                      >
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap text-[10.5px]">
                            <span className="bg-[var(--workspace-bg)] text-[var(--text-secondary)] border border-[var(--border-clear)] font-semibold px-1.5 py-0.5 rounded">
                              {n.category}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold uppercase border ${
                                n.level === 'DANGER'
                                  ? 'bg-[#FCEEF0] text-[#BB3544] border-[#BB3544]/40'
                                  : n.level === 'WARNING'
                                  ? 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40'
                                  : 'bg-[#EAF7EF] text-[#1e905e] border-[#1e905e]/40'
                              }`}
                            >
                              {n.level}
                            </span>
                            <span className="text-[var(--text-muted)] ml-auto tabular-nums">
                              {new Date(n.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })}
                            </span>
                          </div>

                          <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                            {n.product_obj ? n.product_obj.name : 'System Batch Run'}
                          </span>
                          <p className="text-[12px] text-[var(--text-secondary)] leading-snug">{n.message}</p>
                        </div>

                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => handleMarkAsRead(n.id)}
                            title="Mark as read"
                            className="w-7 h-7 flex items-center justify-center rounded-[7px] bg-[var(--workspace-bg)] border-[1.5px] border-[var(--border-clear)] text-[var(--text-secondary)] hover:bg-[var(--action-fill)] hover:border-[var(--inverse-ground)] hover:text-[var(--action-label)] font-bold shrink-0 cursor-pointer"
                          >
                            ✓
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <NavLink
                  to="/notification"
                  onClick={() => setOpenMessage(false)}
                  className="text-center text-[12px] font-semibold text-[var(--text-primary)] py-2 border-[1.5px] border-[var(--border-clear)] bg-[var(--surface)] hover:bg-[var(--action-fill)] hover:border-[var(--inverse-ground)] hover:text-[var(--action-label)] rounded-[8px]"
                >
                  See all messages →
                </NavLink>
              </div>
            )}
          </AutoClose>
        )}

        {/* User Avatar + Account Dropdown */}
        <AutoClose
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          className="relative"
        >
          <button
            type="button"
            aria-label="Profile menu"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((prev) => !prev)}
            className="w-[34px] h-[34px] rounded-full bg-[var(--surface)] border-[1.5px] border-[var(--border-clear)] hover:border-[var(--inverse-ground)] text-[var(--text-primary)] text-[12px] font-bold uppercase flex items-center justify-center cursor-pointer"
          >
            {user?.username ? user.username.charAt(0) : 'U'}
          </button>

          {profileOpen && (
            <div className="erp-panel !rounded-[12px] absolute right-0 mt-2 w-48 shadow-lg py-1.5 flex flex-col z-30">
              <div className="px-3.5 py-2 border-b-[1.5px] border-[var(--hairline)]">
                <p className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                  {user?.username || 'User'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                  {user?.email || getRoleLabel()}
                </p>
              </div>

              <div className="p-1 flex flex-col gap-0.5">
                <NavLink
                  to="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="px-2.5 py-1.5 rounded-[7px] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] flex items-center gap-2"
                >
                  <NavIcon className="w-[15px] h-[15px]">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M20 21a8 8 0 0 0-16 0" />
                  </NavIcon>
                  Profile
                </NavLink>
              </div>

              <div className="px-1 pt-1 border-t-[1.5px] border-[var(--hairline)]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-2.5 py-1.5 rounded-[7px] text-[13px] font-medium text-[#BB3544] hover:bg-[#FCEEF0] flex items-center gap-2 text-left cursor-pointer"
                >
                  <NavIcon className="w-[15px] h-[15px]">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </NavIcon>
                  Log out
                </button>
              </div>
            </div>
          )}
        </AutoClose>
      </div>
    </header>
  );
}
