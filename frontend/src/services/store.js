import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from './api';

/**
 * Authentication Store
 */
export const useAuthStore = create(
    persist(
        (set, get) => ({
            user: null,
            token: null,
            isAuthenticated: false,

            login: async (email, password) => {
                try {
                    const response = await api.post('/api/v1/auth/login', { email, password });
                    const { user, token } = response.data;

                    set({ user, token, isAuthenticated: true });
                    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

                    return { success: true };
                } catch (error) {
                    return {
                        success: false,
                        error: error.response?.data?.message || 'Login failed'
                    };
                }
            },

            logout: () => {
                set({ user: null, token: null, isAuthenticated: false });
                delete api.defaults.headers.common['Authorization'];
            },

            setAuth: (user, token) => {
                set({ user, token, isAuthenticated: true });
                api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
            },

            getVertical: () => get().user?.vertical || null,
        }),
        {
            name: 'auth-storage',
            partialize: (state) => ({
                user: state.user,
                token: state.token,
                isAuthenticated: state.isAuthenticated,
            }),
        }
    )
);

/**
 * UI Store
 */
export const useUIStore = create((set) => ({
    sidebarOpen: true,
    theme: 'light',
    notifications: [],

    toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    setTheme: (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        set({ theme });
    },

    addNotification: (notification) => set((state) => ({
        notifications: [...state.notifications, { id: Date.now(), ...notification }],
    })),

    removeNotification: (id) => set((state) => ({
        notifications: state.notifications.filter((n) => n.id !== id),
    })),
}));

/**
 * PsychoManager Store
 */
export const usePsychoStore = create((set, get) => ({
    patients: [],
    appointments: [],
    todayAppointments: [],
    pendingPayments: [],
    loading: false,

    fetchPatients: async (search = '') => {
        set({ loading: true });
        try {
            const response = await api.get('/api/v1/psycho/patients', { params: { search } });
            set({ patients: response.data.data, loading: false });
        } catch (error) {
            console.error('Failed to fetch patients:', error);
            set({ loading: false });
        }
    },

    fetchTodayAppointments: async () => {
        try {
            const response = await api.get('/api/v1/psycho/appointments/today');
            set({ todayAppointments: response.data.appointments });
        } catch (error) {
            console.error('Failed to fetch today appointments:', error);
        }
    },

    fetchPendingPayments: async () => {
        try {
            const response = await api.get('/api/v1/psycho/appointments/pending-payments');
            set({ pendingPayments: response.data.appointments });
        } catch (error) {
            console.error('Failed to fetch pending payments:', error);
        }
    },

    createPatient: async (data) => {
        try {
            await api.post('/api/v1/psycho/patients', data);
            get().fetchPatients();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.response?.data?.message };
        }
    },
}));

/**
 * BeautyBoss Store
 */
export const useBeautyStore = create((set, get) => ({
    clients: [],
    services: [],
    appointments: [],
    todayAppointments: [],
    availableSlots: [],
    loading: false,

    fetchClients: async (search = '') => {
        set({ loading: true });
        try {
            const response = await api.get('/api/v1/beauty/clients', { params: { search } });
            set({ clients: response.data.data, loading: false });
        } catch (error) {
            console.error('Failed to fetch clients:', error);
            set({ loading: false });
        }
    },

    fetchServices: async () => {
        try {
            const response = await api.get('/api/v1/beauty/services', { params: { active: true } });
            set({ services: response.data.services });
        } catch (error) {
            console.error('Failed to fetch services:', error);
        }
    },

    fetchTodayAppointments: async () => {
        try {
            const response = await api.get('/api/v1/beauty/appointments/today');
            set({ todayAppointments: response.data.appointments });
        } catch (error) {
            console.error('Failed to fetch today appointments:', error);
        }
    },

    fetchAvailableSlots: async (date, duration = 60) => {
        try {
            const response = await api.get('/api/v1/beauty/slots', { params: { date, duration } });
            set({ availableSlots: response.data.slots });
        } catch (error) {
            console.error('Failed to fetch slots:', error);
        }
    },

    createClient: async (data) => {
        try {
            await api.post('/api/v1/beauty/clients', data);
            get().fetchClients();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.response?.data?.message };
        }
    },

    createAppointment: async (data) => {
        try {
            await api.post('/api/v1/beauty/appointments', data);
            get().fetchTodayAppointments();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.response?.data?.message };
        }
    },
}));

export default {
    useAuthStore,
    useUIStore,
    usePsychoStore,
    useBeautyStore,
};
