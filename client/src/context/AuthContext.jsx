import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSession = async () => {
    // Handle OIDC callback token in URL (?authToken=...)
    const params = new URLSearchParams(window.location.search);
    const cbToken = params.get('authToken');
    const cbError = params.get('authError');
    if (cbToken) {
      setToken(cbToken);
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (cbError) {
      window.sessionStorage.setItem('agrishield_auth_error', cbError);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api('/auth/me');
      setUser(data.user);
      setOrganization(data.organization);
      setBranches(data.branches || []);
    } catch {
      setToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
    const onLogout = () => setUser(null);
    window.addEventListener('agrishield:logout', onLogout);
    return () => window.removeEventListener('agrishield:logout', onLogout);
  }, []);

  const login = async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization);
    setBranches(data.branches || []);
    return data;
  };

  const register = async (payload) => {
    const data = await api('/auth/register', { method: 'POST', body: payload });
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization);
    setBranches(data.branches || []);
    return data;
  };

  const loginWithGoogle = async (credential) => {
    const data = await api('/auth/google', { method: 'POST', body: { credential } });
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization);
    setBranches(data.branches || []);
    return data;
  };

  const logout = () => {
    setToken('');
    setUser(null);
  };

  const refreshOrg = async () => {
    try {
      const data = await api('/auth/me');
      setUser(data.user);
      setOrganization(data.organization);
      setBranches(data.branches || []);
    } catch {}
  };

  return (
    <AuthContext.Provider value={{ user, organization, branches, loading, login, register, loginWithGoogle, logout, refreshOrg }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
