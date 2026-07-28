import { create } from 'zustand';
import { api } from '../lib/axios';

interface AuthState {
    user: { id: string; email: string } | null;
    isAuthenticated: boolean;
    isCheckingAuth: boolean;
    setAuth: (user: any) => void;
    checkAuth: () => Promise<void>;
    logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    isAuthenticated: false,
    isCheckingAuth: true,

    setAuth: (user) => set({ user, isAuthenticated: true }),

    checkAuth: async () => {
        try {
            const res = await api.get('/api/users/me');
            set({ user: res.data.user, isAuthenticated: true, isCheckingAuth: false });
        } catch (error) {
            set({ user: null, isAuthenticated: false, isCheckingAuth: false });
        }
    },

    logout: async () => {
        try {
            await api.post('/api/users/logout');
        } catch (error) {
            console.error(error);
        } finally {
            set({ user: null, isAuthenticated: false });
        }
    }
}));