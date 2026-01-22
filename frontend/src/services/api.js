import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '',
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor - Add auth token and request ID
api.interceptors.request.use(
    (config) => {
        // Add request ID for tracing
        config.headers['X-Request-ID'] = generateRequestId();

        // Get token from localStorage if exists
        const authData = localStorage.getItem('auth-storage');
        if (authData) {
            try {
                const { state } = JSON.parse(authData);
                if (state?.token) {
                    config.headers['Authorization'] = `Bearer ${state.token}`;
                }
            } catch (e) {
                console.error('Failed to parse auth data:', e);
            }
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor - Handle errors
api.interceptors.response.use(
    (response) => response,
    (error) => {
        const { response } = error;

        // Handle specific error codes
        if (response?.status === 401) {
            // Token expired or invalid
            localStorage.removeItem('auth-storage');
            window.location.href = '/login';
        }

        if (response?.status === 403 && response?.data?.code === 'TENANT_SUSPENDED') {
            // Tenant suspended - show suspension notice
            window.location.href = '/suspended';
        }

        if (response?.status === 429) {
            // Rate limited
            console.warn('Rate limited. Please wait before making more requests.');
        }

        return Promise.reject(error);
    }
);

// Generate unique request ID
function generateRequestId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

export default api;
