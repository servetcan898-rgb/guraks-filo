import { create } from 'zustand';
import { api } from '../services/api';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: 'admin' | 'manager';
  roleLabel: string;
  initials: string;
  assignedVehicleIds: string[];
  isActive: boolean;
}

const TOKEN_KEY = 'guraks_auth_token';
const USER_KEY = 'guraks_auth_user';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

interface AuthState {
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  user: AuthUser | null;
  token: string | null;
  setSession: (token: string, user: AuthUser, remember?: boolean) => void;
  initAuth: () => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: Boolean(getStoredToken() && getStoredUser()),
  isCheckingAuth: Boolean(getStoredToken()),
  user: getStoredUser(),
  token: getStoredToken(),

  setSession: (token, user, remember = true) => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);

    const store = remember ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, token);
    store.setItem(USER_KEY, JSON.stringify(user));
    set({ isAuthenticated: true, isCheckingAuth: false, token, user });
  },

  initAuth: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ isAuthenticated: false, isCheckingAuth: false, user: null, token: null });
      return;
    }
    try {
      const res = await api.get('/auth/me');
      const freshUser: AuthUser = res.data.user;
      const inLocal = Boolean(localStorage.getItem(TOKEN_KEY));
      const store = inLocal ? localStorage : sessionStorage;
      store.setItem(USER_KEY, JSON.stringify(freshUser));
      set({ isAuthenticated: true, isCheckingAuth: false, user: freshUser, token });
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      set({ isAuthenticated: false, isCheckingAuth: false, user: null, token: null });
    }
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    set({ isAuthenticated: false, isCheckingAuth: false, user: null, token: null });
  },
}));
