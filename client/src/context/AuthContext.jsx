// Holds the logged-in user and their wallet for the whole app.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [token, setTokenState] = useState(getToken());
  const [loading, setLoading] = useState(!!getToken());

  const logout = useCallback(() => {
    setToken(null);
    setTokenState(null);
    setUser(null);
    setWallet(null);
  }, []);

  // Reload the user and wallet (after paying, depositing, editing the profile...).
  const refresh = useCallback(async () => {
    const { data } = await api('/auth/me');
    setUser(data.user);
    setWallet(data.wallet);
    return data;
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout); // an expired token anywhere logs the user out
    if (!token) return;
    refresh()
      .catch(logout)
      .finally(() => setLoading(false));
  }, [token, refresh, logout]);

  const saveSession = (data) => {
    setToken(data.token);
    setUser(data.user);
    setTokenState(data.token);
  };

  const login = async (email, password) => saveSession((await api('/auth/login', { method: 'POST', body: { email, password } })).data);
  const register = async (form) => saveSession((await api('/auth/register', { method: 'POST', body: form })).data);

  return (
    <AuthContext.Provider value={{ user, wallet, token, loading, login, register, logout, refresh, setWallet }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
