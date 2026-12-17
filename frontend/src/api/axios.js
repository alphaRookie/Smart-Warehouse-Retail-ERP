import axios from 'axios';

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Before send response: Automatically attach Bearer token to requests if it exists
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// After every response: if the token is expired, missing, or invalid, kick the user out
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthPage = window.location.pathname.startsWith('/login');

    // Redirect on ANY 401 while inside the app (even if localStorage was wiped manually)
    if (error.response?.status === 401 && !isAuthPage) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');

      window.location.href = '/login?expired=true'; // Force redirect to login page and show the expired session banner
    }
    return Promise.reject(error);
  }
);

export default API;
