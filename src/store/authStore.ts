import { create } from 'zustand';

interface AuthState {
  isAuthenticated: boolean;
  user: { name: string; role: string; initials: string } | null;
  login: (email: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  user: null,
  login: (email: string) => set({ 
    isAuthenticated: true, 
    user: { 
      name: email.split('@')[0].charAt(0).toUpperCase() + email.split('@')[0].slice(1) || 'Kullanıcı', 
      role: 'Süper Admin', 
      initials: (email.charAt(0) + (email.charAt(1) || '')).toUpperCase() 
    } 
  }),
  logout: () => set({ isAuthenticated: false, user: null }),
}));
