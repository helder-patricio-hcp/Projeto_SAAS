import { NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore, useUIStore } from '../../services/store';
import {
    LayoutDashboard,
    Users,
    Calendar,
    MessageCircle,
    Settings,
    LogOut,
    Scissors,
    Brain,
    ChevronLeft,
    ChevronRight,
    Menu,
    Sparkles,
    CreditCard,
} from 'lucide-react';
import './AppLayout.css';

/**
 * Navigation items by vertical
 */
const NAVIGATION = {
    psychology: [
        { path: '/psycho', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/psycho/patients', icon: Users, label: 'Pacientes' },
        { path: '/psycho/appointments', icon: Calendar, label: 'Agenda' },
        { path: '/psycho/messaging', icon: MessageCircle, label: 'Mensagens' },
    ],
    beauty: [
        { path: '/beauty', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/beauty/clients', icon: Users, label: 'Clientes' },
        { path: '/beauty/appointments', icon: Calendar, label: 'Agenda' },
        { path: '/beauty/services', icon: Scissors, label: 'Serviços' },
        { path: '/beauty/messaging', icon: MessageCircle, label: 'Mensagens' },
    ],
    admin: [
        { path: '/admin', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/admin/tenants', icon: Users, label: 'Tenants' },
        { path: '/admin/billing', icon: CreditCard, label: 'Faturação' },
        { path: '/admin/settings', icon: Settings, label: 'Configurações' },
    ],
};

/**
 * Sidebar Component
 */
function Sidebar({ vertical }) {
    const { sidebarOpen, toggleSidebar } = useUIStore();
    const { user, logout } = useAuthStore();
    const navigate = useNavigate();

    const navItems = NAVIGATION[vertical] || [];

    const verticalConfig = {
        psychology: {
            icon: Brain,
            title: 'PsychoManager',
            subtitle: 'Gestão Clínica',
            themeClass: 'sidebar-psycho',
        },
        beauty: {
            icon: Sparkles,
            title: 'BeautyBoss',
            subtitle: 'Gestão de Salão',
            themeClass: 'sidebar-beauty',
        },
        admin: {
            icon: Settings,
            title: 'Control Plane',
            subtitle: 'Administração',
            themeClass: 'sidebar-admin',
        },
    };

    const config = verticalConfig[vertical] || verticalConfig.admin;
    const Icon = config.icon;

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <aside className={`sidebar ${config.themeClass} ${sidebarOpen ? '' : 'collapsed'}`}>
            {/* Logo / Brand */}
            <div className="sidebar-header">
                <div className="sidebar-brand">
                    <div className="sidebar-logo">
                        <Icon size={24} />
                    </div>
                    {sidebarOpen && (
                        <div className="sidebar-title-group">
                            <h1 className="sidebar-title">{config.title}</h1>
                            <span className="sidebar-subtitle">{config.subtitle}</span>
                        </div>
                    )}
                </div>
                <button className="sidebar-toggle" onClick={toggleSidebar}>
                    {sidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                </button>
            </div>

            {/* Navigation */}
            <nav className="sidebar-nav">
                {navItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                            `sidebar-link ${isActive ? 'active' : ''}`
                        }
                        end={item.path === '/psycho' || item.path === '/beauty' || item.path === '/admin'}
                    >
                        <item.icon size={20} />
                        {sidebarOpen && <span>{item.label}</span>}
                    </NavLink>
                ))}
            </nav>

            {/* User Section */}
            <div className="sidebar-footer">
                {sidebarOpen && user && (
                    <div className="sidebar-user">
                        <div className="sidebar-user-avatar">
                            {user.fullName?.charAt(0) || 'U'}
                        </div>
                        <div className="sidebar-user-info">
                            <span className="sidebar-user-name">{user.fullName}</span>
                            <span className="sidebar-user-role">{user.role}</span>
                        </div>
                    </div>
                )}

                <button className="sidebar-link logout" onClick={handleLogout}>
                    <LogOut size={20} />
                    {sidebarOpen && <span>Sair</span>}
                </button>
            </div>
        </aside>
    );
}

/**
 * Top Header Component
 */
function TopHeader({ vertical }) {
    const { toggleSidebar } = useUIStore();

    return (
        <header className="top-header">
            <button className="mobile-menu-btn" onClick={toggleSidebar}>
                <Menu size={24} />
            </button>

            <div className="header-right">
                {/* Notifications, search, etc. can go here */}
            </div>
        </header>
    );
}

/**
 * Main Layout Component
 */
export default function AppLayout({ children, vertical = 'psychology' }) {
    const { sidebarOpen } = useUIStore();

    return (
        <div className={`app-layout vertical-${vertical}`}>
            <Sidebar vertical={vertical} />

            <div className={`main-wrapper ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
                <TopHeader vertical={vertical} />
                <main className="main-content">
                    {children}
                </main>
            </div>
        </div>
    );
}
