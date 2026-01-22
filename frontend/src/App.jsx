import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './services/store';

// Layouts
import AppLayout from './components/Layout/AppLayout';

// Auth Pages
import LoginPage from './pages/LoginPage';

// Control Plane
import AdminDashboard from './modules/control-plane/AdminDashboard';

// PsychoManager Pages
import PsychoDashboard from './modules/psycho/PsychoDashboard';
import PatientsPage from './modules/psycho/PatientsPage';
import PsychoAppointmentsPage from './modules/psycho/AppointmentsPage';

// BeautyBoss Pages
import BeautyDashboard from './modules/beauty/BeautyDashboard';
import ClientsPage from './modules/beauty/ClientsPage';
import BeautyAppointmentsPage from './modules/beauty/AppointmentsPage';
import ServicesPage from './modules/beauty/ServicesPage';

// Shared Pages
import MessagingPage from './pages/MessagingPage';
import NotFoundPage from './pages/NotFoundPage';

/**
 * Protected Route wrapper
 */
function ProtectedRoute({ children, requiredVertical = null }) {
    const { isAuthenticated, user } = useAuthStore();

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    if (requiredVertical && user?.vertical !== requiredVertical) {
        return <Navigate to="/" replace />;
    }

    return children;
}

/**
 * Main App Component
 */
export default function App() {
    const { isAuthenticated, user } = useAuthStore();

    // Determine home route based on vertical
    const getHomeRoute = () => {
        if (!isAuthenticated) return '/login';
        if (user?.role === 'admin') return '/admin';
        if (user?.vertical === 'PSYCHOLOGY') return '/psycho';
        if (user?.vertical === 'BEAUTY') return '/beauty';
        return '/login';
    };

    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />

            {/* Redirect root to appropriate dashboard */}
            <Route
                path="/"
                element={<Navigate to={getHomeRoute()} replace />}
            />

            {/* Admin Routes */}
            <Route path="/admin" element={
                <ProtectedRoute>
                    <AppLayout vertical="admin">
                        <AdminDashboard />
                    </AppLayout>
                </ProtectedRoute>
            } />

            {/* PsychoManager Routes */}
            <Route path="/psycho" element={
                <ProtectedRoute requiredVertical="PSYCHOLOGY">
                    <AppLayout vertical="psychology">
                        <PsychoDashboard />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/psycho/patients" element={
                <ProtectedRoute requiredVertical="PSYCHOLOGY">
                    <AppLayout vertical="psychology">
                        <PatientsPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/psycho/appointments" element={
                <ProtectedRoute requiredVertical="PSYCHOLOGY">
                    <AppLayout vertical="psychology">
                        <PsychoAppointmentsPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/psycho/messaging" element={
                <ProtectedRoute requiredVertical="PSYCHOLOGY">
                    <AppLayout vertical="psychology">
                        <MessagingPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            {/* BeautyBoss Routes */}
            <Route path="/beauty" element={
                <ProtectedRoute requiredVertical="BEAUTY">
                    <AppLayout vertical="beauty">
                        <BeautyDashboard />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/beauty/clients" element={
                <ProtectedRoute requiredVertical="BEAUTY">
                    <AppLayout vertical="beauty">
                        <ClientsPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/beauty/appointments" element={
                <ProtectedRoute requiredVertical="BEAUTY">
                    <AppLayout vertical="beauty">
                        <BeautyAppointmentsPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/beauty/services" element={
                <ProtectedRoute requiredVertical="BEAUTY">
                    <AppLayout vertical="beauty">
                        <ServicesPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            <Route path="/beauty/messaging" element={
                <ProtectedRoute requiredVertical="BEAUTY">
                    <AppLayout vertical="beauty">
                        <MessagingPage />
                    </AppLayout>
                </ProtectedRoute>
            } />

            {/* 404 */}
            <Route path="*" element={<NotFoundPage />} />
        </Routes>
    );
}
