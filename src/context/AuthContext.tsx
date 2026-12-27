import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../services/api';
import { useToast } from './ToastContext';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<boolean>;
  register: (email: string, fullName: string, password?: string) => Promise<boolean>;
  logout: () => void;
  switchUserRole: (role: User['role']) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const { success, error, info } = useToast();

  useEffect(() => {
    // Check initial user and JWT token from storage
    const initialUser = api.auth.getCurrentUser();
    const initialToken = api.auth.getToken();
    setUser(initialUser);
    setToken(initialToken);
    setIsLoading(false);
  }, []);

  const login = async (email: string, password?: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      // Calls POST /api/v1/auth/login, fetches JWT, and stores it for Authorization: Bearer <token>
      const result = await api.auth.login({
        email,
        password: password || 'Default123!',
      });

      setUser(result.user);
      setToken(result.token);
      success('Signed In Successfully', `Logged in as ${result.user.fullName}. JWT token active.`);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      error('Login Failed', err?.message || 'Unable to sign in');
      setIsLoading(false);
      return false;
    }
  };

  const register = async (email: string, fullName: string, password?: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      // Register with Vietnamese language and VND currency as defaults
      const newUser = await api.auth.createUser({
        email,
        fullName,
        password: password || 'Default123!',
        language: 'vi',
        currency: 'VND',
      });

      // After user is created, log them in to fetch their JWT token
      const loginResult = await api.auth.login({
        email,
        password: password || 'Default123!',
      });

      setUser(loginResult.user);
      setToken(loginResult.token);
      success('Account Created & Signed In', `Welcome to Property Manager, ${newUser.fullName}!`);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      error('Registration Failed', err?.message || 'Could not register user');
      setIsLoading(false);
      return false;
    }
  };

  const logout = () => {
    api.auth.logout();
    setUser(null);
    setToken(null);
    info('Logged Out', 'You have been signed out and your JWT session was cleared.');
  };

  const switchUserRole = (role: User['role']) => {
    if (!user) return;
    const updated = { ...user, role };
    api.auth.setCurrentUser(updated);
    setUser(updated);
    info('Role Updated', `Active role set to ${role}`);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        switchUserRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
