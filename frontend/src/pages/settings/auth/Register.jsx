import { useState } from 'react';
import API from '../../../api/axios';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../../components/layout/AuthLayout';
import toast from 'react-hot-toast';

// shared eye toggle SVG so both password fields stay in sync without duplicating markup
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

export default function RegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState([]); // always an array so .map() never crashes
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    phone_number: '',
    password: '',
    confirm_password: '',
  });

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage([]);
    setLoading(true);
    try {
      const response = await API.post('/users/register', formData);

      // store session
      localStorage.setItem('access_token', response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      navigate('/dashboard');
      toast.success(`Welcome to Smart Inventory System ${formData.username}`);
    } catch (err) {
      // inline list for 400 validation errors, toast for server/network failures
      if (err.response?.status === 400) {
        const raw = err.response.data;
        setErrorMessage(typeof raw === 'string' ? [raw] : Object.values(raw).flat());
      } else {
        toast.error('Could not contact Django backend engine');
      }
      console.error('Failed to register:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const response = await API.post('/users/google', {
        access_token: credentialResponse.credential,
        id_token: credentialResponse.credential,
      });

      // store session
      localStorage.setItem('access_token', response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      navigate('/dashboard');
      toast.success(`Welcome to Smart Inventory System ${response.data.user.username}`);
    } catch (err) {
      toast.error('Google registration failed');
      console.error(err.response?.data);
    }
  };

  // shared form tokens reading CSS variables from index.css for automatic light/dark support
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Join us today! Enter your details below."
      onGoogleSuccess={handleGoogleSuccess}
      onGoogleError={() => console.log('Google Auth Failed')}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage.length > 0 && (
          <ul className="text-xs font-medium text-[#BB3544] bg-[#FCEEF0] border border-[#BB3544]/40 px-3.5 py-2.5 rounded-xl list-disc list-inside space-y-0.5">
            {errorMessage.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}

        <div>
          <label className={labelClass}>Username</label>
          <input
            type="text"
            name="username"
            required
            value={formData.username}
            onChange={handleChange}
            placeholder="Choose a username"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Email</label>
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
          <label className={labelClass}>Phone Number</label>
          <input
            type="tel"
            name="phone_number"
            value={formData.phone_number}
            onChange={handleChange}
            placeholder="+62 555 000 0000"
            className={`${inputClass} tabular-nums`}
          />
        </div>

        {/* Password Field */}
        <div>
          <label className={labelClass}>Password</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              required
              value={formData.password}
              onChange={handleChange}
              placeholder="Create a strong password"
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

        {/* Confirm Password Field */}
        <div>
          <label className={labelClass}>Confirm Password</label>
          <div className="relative">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              name="confirm_password"
              required
              value={formData.confirm_password}
              onChange={handleChange}
              placeholder="Confirm your password"
              className={`${inputClass} !pr-9`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              <EyeToggleIcon visible={showConfirmPassword} />
            </button>
          </div>
        </div>

        {/* adaptive black/white CTA matching other form submit buttons */}
        <button
          type="submit"
          disabled={loading}
          className="erp-btn-inverse mt-2 w-full"
        >
          {loading ? 'Creating Account...' : 'Sign Up'}
        </button>

        <p className="text-center text-xs text-[var(--text-muted)] mt-3">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
          >
            Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
