import axios from 'axios';

/**
 * Shared axios instance.
 *
 * Why: every API call uses one instance so we always hit the same base URL
 * and always send the httpOnly JWT cookie (withCredentials).
 *
 * In development the Vite proxy forwards /api → localhost:5000, so VITE_API_URL
 * can be left empty.  In production set it to the deployed Express URL.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  withCredentials: true, // include httpOnly cookie on every request
  headers: {
    'Content-Type': 'application/json',
  },
});

export default api;
