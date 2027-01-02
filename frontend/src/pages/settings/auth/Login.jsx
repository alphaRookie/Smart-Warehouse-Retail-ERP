import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import API from '../../../api/axios';
import AuthLayout from '../../../components/layout/AuthLayout';
import toast from 'react-hot-toast';

// shared eye toggle SVG matching Register, ForgotPassword, and Profile
function EyeToggleIcon({ visible }) {
  return visible ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.65}
      stroke="currentColor"
      className="w-4 h-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.65}
      stroke="currentColor"
      className="w-4 h-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
      />
    </svg>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState([]); // always an array so .map() never crashes
  const [formData, setFormData] = useState({ email: '', password: '', rememberMe: false });

  const [searchParams, setSearchParams] = useSearchParams();
  const [isExpired] = useState(() => searchParams.get('expired') === 'true'); // latch once on mount so we can strip ?expired=true from the URL without hiding the banner
  useEffect(() => {
    if (searchParams.get('expired') === 'true') {
      const next = new URLSearchParams(searchParams);
      next.delete('expired');
      // replace: true cleans the address bar without adding an extra back-button entry
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // checkbox inputs store state in `checked`, text inputs use `value`
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage([]);
    try {
      const response = await API.post('/users/login', formData);

      // store tokens & user profile so refreshes keep the session alive
      localStorage.setItem('access_token', response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      navigate('/dashboard');
      toast.success(`Welcome back ${response.data.user.username}`);
    } catch (err) {
      // inline banner for 400 validation errors, toast for server/network failures
      if (err.response?.status === 400) {
        const raw = err.response.data;
        setErrorMessage(typeof raw === 'string' ? [raw] : Object.values(raw).flat());
      } else {
        toast.error('Could not contact Django backend engine');
      }
      console.error('Failed to login:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      // pass the single Google token under both keys the backend expects
      const response = await API.post('/users/google', {
        id_token: credentialResponse.credential,
        access_token: credentialResponse.credential,
      });

      localStorage.setItem('access_token', response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      navigate('/dashboard');
      toast.success(`Welcome back ${response.data.user.username}`);
    } catch (err) {
      toast.error('Google login failed');
      console.error(err.response?.data);
    }
  };

  // shared classes wired to index.css tokens so light/dark flip automatically
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <AuthLayout
      title="Login"
      subtitle="Welcome back! Please enter your credentials."
      onGoogleSuccess={handleGoogleSuccess}
      onGoogleError={() => console.log('Google Login Failed')}
    >
      {/* TODO: only show when session times out while away, not on manual logout */}
      {isExpired && (
        <div className="mb-4 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-[#FFF6E5] border border-[#af7510]/40 text-[#af7510] text-xs font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-[#af7510] mt-1.5 shrink-0" />
          <span>Your session expired while you were away. Please log in again.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage.length > 0 && (
          <div className="flex items-start gap-2 text-xs font-medium text-[#BB3544] bg-[#FCEEF0] border border-[#BB3544]/40 px-3.5 py-2.5 rounded-xl">
            {errorMessage.length === 1 ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-[#BB3544] mt-1.5 shrink-0" />
                <span>{errorMessage[0]}</span>
              </>
            ) : (
              <ul className="list-disc list-inside space-y-0.5">
                {errorMessage.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div>
          <label className={`${labelClass} mb-1.5`}>Email</label>
          <input
            type="email"
            name="email"
            required
            value={formData.email}
            onChange={handleChange}
            placeholder="Enter your email"
            className={inputClass}
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label className={labelClass}>Password</label>
            <Link
              to="/forgot-password"
              className="text-[11.5px] font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              required
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className={`${inputClass} !pr-9`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <EyeToggleIcon visible={showPassword} />
            </button>
          </div>
        </div>

        <div className="flex items-center">
          {/* accent matches the dark/light inverse fill without bringing in indigo */}
          <input
            type="checkbox"
            id="rememberMe"
            name="rememberMe"
            checked={formData.rememberMe}
            onChange={handleChange}
            className="h-3.5 w-3.5 accent-[var(--inverse-ground)] rounded cursor-pointer"
          />
          <label
            htmlFor="rememberMe"
            className="ml-2 block text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none"
          >
            Remember me
          </label>
        </div>

        {/* adaptive solid CTA matching the other auth forms */}
        <button
          type="submit"
          disabled={loading}
          className="erp-btn-inverse w-full justify-center disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        <p className="text-center text-xs text-[var(--text-muted)] mt-4">
          Don't have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
          >
            Create Account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
