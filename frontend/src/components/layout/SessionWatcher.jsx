import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import API from '../../api/axios';

const WARNING_THRESHOLD_SEC = Number(import.meta.env.VITE_SESSION_WARNING_SEC) || 180; // start warning 3 minutes (180s) before token expires
const DISMISSED_KEY = 'session_warning_dismissed_for'; // shared across all open tabs via localStorage

// Decode JWT middle payload without external libraries to read its 'exp' timestamp
function getTokenExpiry(token) {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp ? payload.exp * 1000 : null; // convert Unix seconds -> ms
  } catch {
    return null;
  }
}

export default function SessionWatcher() {
  const navigate = useNavigate();
  const location = useLocation();

  const [secondsLeft, setSecondsLeft] = useState(null);
  const [status, setStatus] = useState('active'); // 'active' | 'warning' | 'expired'
  const [extending, setExtending] = useState(false);

  // Wipe dead tokens and lock the screen with the Expired modal (stay on current route so other tabs can auto-resume)
  const handleSessionExpired = useCallback(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    localStorage.removeItem(DISMISSED_KEY); // clean up old dismissal flag
    setStatus('expired');
    setSecondsLeft(0);
  }, []);

  // Dismiss the 3-min warning across ALL open tabs for this specific token expiry
  const handleLetItFinish = () => {
    const expiryMs = getTokenExpiry(localStorage.getItem('access_token'));
    if (expiryMs) {
      localStorage.setItem(DISMISSED_KEY, String(expiryMs)); // broadcasts 'storage' event to all other tabs
    }
    setStatus('active'); // hide modal in current tab immediately
  };

  // Exchange refresh_token for a fresh access_token + rotated refresh_token
  const handleExtendSession = async () => {
    const refresh = localStorage.getItem('refresh_token');
    if (!refresh) {
      handleSessionExpired();
      return;
    }

    setExtending(true);
    try {
      const res = await API.post('/users/token/refresh', { refresh });
      localStorage.setItem('access_token', res.data.access);
      if (res.data.refresh) {
        localStorage.setItem('refresh_token', res.data.refresh); // save rotated refresh token
      }
      localStorage.removeItem(DISMISSED_KEY); // reset dismissal so next cycle warns again
      setStatus('active');
    } catch {
      handleSessionExpired(); // refresh token expired -> lock screen
    } finally {
      setExtending(false);
    }
  };

  // Monitor token expiry & auto-unlock if another tab logs back in with a fresh access_token
  useEffect(() => {
    const checkExpiry = () => {
      const access = localStorage.getItem('access_token');
      const expiryMs = getTokenExpiry(access);

      // No valid token -> stay locked in 'expired' state (keeps current page mounted underneath)
      if (!access || !expiryMs) {
        if (status !== 'expired') handleSessionExpired();
        return;
      }

      const remaining = Math.floor((expiryMs - Date.now()) / 1000);
      const isDismissedAcrossTabs = localStorage.getItem(DISMISSED_KEY) === String(expiryMs);

      if (remaining <= 0) {
        if (status !== 'expired') handleSessionExpired();
      } else if (remaining <= WARNING_THRESHOLD_SEC) {
        setSecondsLeft(remaining);
        setStatus(isDismissedAcrossTabs ? 'active' : 'warning');
      } else {
        // Fresh valid token detected (e.g., logged in on another tab) -> auto-unlock this tab
        setSecondsLeft(remaining);
        setStatus('active');
      }
    };

    checkExpiry();
    const interval = setInterval(checkExpiry, 1000);
    window.addEventListener('focus', checkExpiry); // catches laptop wake-up immediately
    window.addEventListener('storage', checkExpiry); // auto-unlocks all tabs when 1 tab logs in
    document.addEventListener('visibilitychange', checkExpiry); // catches switching back to tab

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkExpiry);
      window.removeEventListener('storage', checkExpiry);
      document.removeEventListener('visibilitychange', checkExpiry);
    };
  }, [status, handleSessionExpired]);

  const formatTime = (secs) => {
    const mins = Math.floor(Math.max(0, secs) / 60);
    const rem = Math.max(0, secs) % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (status === 'active') {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4">
        {status === 'warning' ? (
          <>
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-lg">
                ⏳
              </span>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Session Expiring Soon</h3>
                <p className="text-xs text-gray-500">
                  Your session will end in{' '}
                  <span className="font-mono font-bold text-amber-700">
                    {formatTime(secondsLeft)}
                  </span>
                </p>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              Would you like to extend your session to keep working, or let it finish automatically?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleLetItFinish}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 rounded-lg border border-gray-300"
              >
                Let It Finish
              </button>
              <button
                type="button"
                onClick={handleExtendSession}
                disabled={extending}
                className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {extending ? 'Extending...' : 'Extend Session'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-lg">
                🔒
              </span>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Session Expired</h3>
                <p className="text-xs text-gray-500">Your session ended while you were away</p>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              Please log in again to continue where you left off.
            </p>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() =>
                  navigate('/login?expired=true', {
                    state: { from: location.pathname }, // lets Login redirect back to this exact page
                    replace: true,
                  })
                }
                className="w-full sm:w-auto px-5 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Log In Again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
