import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/auth/me', { signal: controller.signal }).then(({ user }) => setUser(user)).catch((error) => {
      if (error.name === 'AbortError') return;
      if (error.status === 401) {
        localStorage.removeItem('studyspace_token');
        localStorage.removeItem('studyspace_user');
      } else setSessionError(error.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const authenticate = async (path, body) => {
    const data = await api('/auth/' + path, { method: 'POST', body });
    if (data.token) localStorage.setItem('studyspace_token', data.token);
    setUser(data.user);
    setSessionError('');
    return data;
  };

  const login = (email, password) => authenticate('login', { email, password });
  const register = (name, email, password) => authenticate('register', { name, email, password });
  const requestReset = (email) => api('/auth/forgot-password', { method: 'POST', body: { email } });
  const resetPassword = async (token, newPassword) => {
    const result = await api('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
    localStorage.removeItem('studyspace_token');
    localStorage.removeItem('studyspace_user');
    setUser(null);
    setSessionError('');
    return result;
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    localStorage.removeItem('studyspace_token');
    localStorage.removeItem('studyspace_user');
    setUser(null);
  };

  const updateUserProfile = async (body) => {
    try {
      const { user: updated } = await api('/auth/profile', { method: 'PUT', body });
      setUser(updated);
      return { success: true, user: updated };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };

  return <AuthContext.Provider value={{
    user, isAuthenticated: Boolean(user), isLoading, sessionError, login, register,
    requestReset, resetPassword, logout, updateUserProfile
  }}>{children}</AuthContext.Provider>;
}

// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
