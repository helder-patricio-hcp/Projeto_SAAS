import { useEffect } from 'react';
import {
    Users,
    Calendar,
    Clock,
    TrendingUp,
    DollarSign,
    ArrowUpRight,
    Sparkles,
    Scissors,
    Star
} from 'lucide-react';
import { useBeautyStore, useAuthStore } from '../../services/store';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import '../psycho/Dashboard.css';

/**
 * BeautyBoss Dashboard - RF-Bea-01, RF-Bea-02, RF-Bea-03
 */
export default function BeautyDashboard() {
    const { user } = useAuthStore();
    const {
        todayAppointments,
        services,
        fetchTodayAppointments,
        fetchServices,
    } = useBeautyStore();

    useEffect(() => {
        fetchTodayAppointments();
        fetchServices();
    }, []);

    // Calculate metrics
    const todayCount = todayAppointments.length;
    const totalRevenue = todayAppointments
        .filter(a => a.status !== 'cancelled')
        .reduce((sum, a) => sum + (a.totalPrice || 0), 0);

    return (
        <div className="dashboard beauty-theme">
            {/* Page Header */}
            <div className="page-header-content">
                <div>
                    <h1>Olá, {user?.fullName?.split(' ')[0]} ✨</h1>
                    <p>{format(new Date(), "EEEE, d 'de' MMMM", { locale: pt })}</p>
                </div>
                <div className="header-actions">
                    <button className="btn btn-primary-beauty">
                        <Calendar size={18} />
                        Novo Agendamento
                    </button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon beauty">
                        <Calendar size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Agendamentos Hoje</span>
                        <span className="stat-value">{todayCount || 8}</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +2 vs ontem
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon beauty">
                        <Users size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Clientes Ativos</span>
                        <span className="stat-value">156</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +12 este mês
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon success">
                        <DollarSign size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Faturação Hoje</span>
                        <span className="stat-value">R$ {(totalRevenue || 1850).toLocaleString('pt-BR')}</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +15% vs média
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon success">
                        <TrendingUp size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Faturação Mensal</span>
                        <span className="stat-value">R$ 28.500</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +18% vs mês anterior
                        </span>
                    </div>
                </div>
            </div>

            {/* Main Content Grid */}
            <div className="dashboard-grid">
                {/* Today's Schedule */}
                <div className="card dashboard-card">
                    <div className="card-header">
                        <h3>Agenda de Hoje</h3>
                        <button className="btn btn-ghost">Ver tudo</button>
                    </div>
                    <div className="schedule-list">
                        <BeautyScheduleItem
                            time="09:00"
                            name="Fernanda Lima"
                            services={['Corte', 'Escova']}
                            duration="1h15min"
                            status="completed"
                        />
                        <BeautyScheduleItem
                            time="10:30"
                            name="Carolina Souza"
                            services={['Coloração']}
                            duration="1h30min"
                            status="in_progress"
                        />
                        <BeautyScheduleItem
                            time="14:00"
                            name="Juliana Costa"
                            services={['Mechas', 'Tratamento']}
                            duration="2h30min"
                            status="confirmed"
                        />
                        <BeautyScheduleItem
                            time="16:30"
                            name="Mariana Alves"
                            services={['Corte Masculino']}
                            duration="30min"
                            status="scheduled"
                        />
                    </div>
                </div>

                {/* AI Assistant Status */}
                <div className="card dashboard-card">
                    <div className="card-header">
                        <h3>Assistente IA</h3>
                        <span className="badge badge-success">Online</span>
                    </div>
                    <div className="ai-status">
                        <div className="ai-avatar">
                            <Sparkles size={32} />
                        </div>
                        <div className="ai-info">
                            <h4>Bella - Assistente Virtual 💇‍♀️</h4>
                            <p>Atendendo clientes no WhatsApp</p>
                        </div>
                    </div>

                    <div className="ai-metrics">
                        <div className="ai-metric">
                            <span className="ai-metric-value">63</span>
                            <span className="ai-metric-label">Mensagens hoje</span>
                        </div>
                        <div className="ai-metric">
                            <span className="ai-metric-value">5</span>
                            <span className="ai-metric-label">Agendamentos</span>
                        </div>
                        <div className="ai-metric">
                            <span className="ai-metric-value">0.9s</span>
                            <span className="ai-metric-label">Tempo médio</span>
                        </div>
                    </div>

                    {/* Recent Interaction */}
                    <div className="recent-interaction">
                        <h4>Última Interação</h4>
                        <div className="interaction-bubble">
                            <span className="interaction-client">Cliente:</span>
                            <p>"Quero agendar um corte e coloração para sábado"</p>
                        </div>
                        <div className="interaction-bubble ai">
                            <span className="interaction-client">Bella:</span>
                            <p>"Oi! ✨ Que ótimo! Temos horários às 10h e às 14h. Para corte + coloração serão 2h15min. Qual prefere?"</p>
                        </div>
                    </div>
                </div>

                {/* Popular Services */}
                <div className="card dashboard-card">
                    <div className="card-header">
                        <h3>Serviços Populares</h3>
                        <button className="btn btn-ghost">Gerir serviços</button>
                    </div>
                    <div className="services-list">
                        <ServiceCard
                            name="Coloração"
                            bookings={18}
                            revenue={2700}
                            trend="+12%"
                        />
                        <ServiceCard
                            name="Corte Feminino"
                            bookings={24}
                            revenue={1920}
                            trend="+8%"
                        />
                        <ServiceCard
                            name="Mechas"
                            bookings={12}
                            revenue={1800}
                            trend="+15%"
                        />
                        <ServiceCard
                            name="Escova"
                            bookings={15}
                            revenue={900}
                            trend="+5%"
                        />
                    </div>
                </div>

                {/* Top Clients */}
                <div className="card dashboard-card">
                    <div className="card-header">
                        <h3>Clientes Fiéis</h3>
                        <button className="btn btn-ghost">Ver todos</button>
                    </div>
                    <div className="clients-list">
                        <TopClientCard
                            name="Fernanda Lima"
                            visits={24}
                            spent={4800}
                            lastVisit="Hoje"
                        />
                        <TopClientCard
                            name="Carolina Souza"
                            visits={18}
                            spent={3600}
                            lastVisit="Há 3 dias"
                        />
                        <TopClientCard
                            name="Juliana Costa"
                            visits={15}
                            spent={3200}
                            lastVisit="Há 1 semana"
                        />
                        <TopClientCard
                            name="Mariana Alves"
                            visits={12}
                            spent={2400}
                            lastVisit="Há 2 semanas"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

// Helper components
function BeautyScheduleItem({ time, name, services, duration, status }) {
    const statusLabels = {
        scheduled: 'Agendado',
        confirmed: 'Confirmado',
        in_progress: 'Em atendimento',
        completed: 'Concluído',
        cancelled: 'Cancelado',
    };

    const statusClasses = {
        scheduled: 'info',
        confirmed: 'success',
        in_progress: 'beauty',
        completed: 'success',
        cancelled: 'error',
    };

    return (
        <div className="schedule-item">
            <div className="schedule-time">
                <Clock size={14} />
                {time}
            </div>
            <div className="schedule-content">
                <span className="schedule-patient">{name}</span>
                <span className="schedule-type">
                    <Scissors size={12} style={{ marginRight: 4 }} />
                    {services.join(' + ')} • {duration}
                </span>
            </div>
            <span className={`badge badge-${statusClasses[status]}`}>
                {statusLabels[status]}
            </span>
        </div>
    );
}

function ServiceCard({ name, bookings, revenue, trend }) {
    return (
        <div className="service-card">
            <div className="service-info">
                <h4>{name}</h4>
                <span>{bookings} agendamentos</span>
            </div>
            <div className="service-stats">
                <span className="service-revenue">R$ {revenue.toLocaleString('pt-BR')}</span>
                <span className="service-trend positive">{trend}</span>
            </div>
        </div>
    );
}

function TopClientCard({ name, visits, spent, lastVisit }) {
    return (
        <div className="client-card">
            <div className="client-avatar">
                {name.charAt(0)}
            </div>
            <div className="client-info">
                <h4>{name}</h4>
                <span>{visits} visitas • Última: {lastVisit}</span>
            </div>
            <div className="client-stats">
                <Star size={14} className="star-icon" />
                <span>R$ {spent.toLocaleString('pt-BR')}</span>
            </div>
        </div>
    );
}
