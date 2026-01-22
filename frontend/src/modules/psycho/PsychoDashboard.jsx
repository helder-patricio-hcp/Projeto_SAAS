import { useEffect } from 'react';
import {
    Users,
    Calendar,
    Clock,
    TrendingUp,
    DollarSign,
    ArrowUpRight,
    ArrowDownRight,
    Brain,
    AlertTriangle
} from 'lucide-react';
import { usePsychoStore, useAuthStore } from '../../services/store';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import './Dashboard.css';

/**
 * PsychoManager Dashboard - RF-Psy-01, RF-Psy-02, RF-Psy-03
 */
export default function PsychoDashboard() {
    const { user } = useAuthStore();
    const {
        todayAppointments,
        pendingPayments,
        fetchTodayAppointments,
        fetchPendingPayments,
    } = usePsychoStore();

    useEffect(() => {
        fetchTodayAppointments();
        fetchPendingPayments();
    }, []);

    // Calculate metrics
    const todayCount = todayAppointments.length;
    const completedCount = todayAppointments.filter(a => a.status === 'completed').length;
    const totalPending = pendingPayments.reduce((sum, a) => sum + (a.price || 0), 0);

    return (
        <div className="dashboard psycho-theme">
            {/* Page Header */}
            <div className="page-header-content">
                <div>
                    <h1>Olá, {user?.fullName?.split(' ')[0]} 👋</h1>
                    <p>{format(new Date(), "EEEE, d 'de' MMMM", { locale: pt })}</p>
                </div>
                <div className="header-actions">
                    <button className="btn btn-primary-psycho">
                        <Calendar size={18} />
                        Nova Sessão
                    </button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon psycho">
                        <Calendar size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Sessões Hoje</span>
                        <span className="stat-value">{todayCount}</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            {completedCount} concluídas
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon psycho">
                        <Users size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Pacientes Ativos</span>
                        <span className="stat-value">24</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +3 este mês
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon warning">
                        <DollarSign size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Pagamentos Pendentes</span>
                        <span className="stat-value">R$ {totalPending.toLocaleString('pt-BR')}</span>
                        <span className="stat-change negative">
                            <ArrowDownRight size={14} />
                            {pendingPayments.length} sessões
                        </span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-icon success">
                        <TrendingUp size={24} />
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">Faturação Mensal</span>
                        <span className="stat-value">R$ 12.400</span>
                        <span className="stat-change positive">
                            <ArrowUpRight size={14} />
                            +12% vs mês anterior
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
                        {todayAppointments.length === 0 ? (
                            <div className="empty-state">
                                <Calendar size={48} />
                                <p>Nenhuma sessão agendada para hoje</p>
                            </div>
                        ) : (
                            todayAppointments.slice(0, 5).map((apt, index) => (
                                <div key={apt.id || index} className="schedule-item">
                                    <div className="schedule-time">
                                        <Clock size={14} />
                                        {format(new Date(apt.scheduledAt), 'HH:mm')}
                                    </div>
                                    <div className="schedule-content">
                                        <span className="schedule-patient">{apt.patient?.fullName}</span>
                                        <span className="schedule-type">{apt.sessionType}</span>
                                    </div>
                                    <span className={`badge badge-${getStatusClass(apt.status)}`}>
                                        {getStatusLabel(apt.status)}
                                    </span>
                                </div>
                            ))
                        )}

                        {/* Demo data if empty */}
                        {todayAppointments.length === 0 && (
                            <>
                                <DemoScheduleItem time="09:00" name="Maria Silva" type="Individual" status="confirmed" />
                                <DemoScheduleItem time="10:00" name="João Santos" type="Casal" status="scheduled" />
                                <DemoScheduleItem time="14:00" name="Ana Oliveira" type="Individual" status="scheduled" />
                                <DemoScheduleItem time="15:30" name="Carlos Melo" type="Família" status="confirmed" />
                            </>
                        )}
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
                            <Brain size={32} />
                        </div>
                        <div className="ai-info">
                            <h4>Clara - Secretária Virtual</h4>
                            <p>Respondendo mensagens no WhatsApp</p>
                        </div>
                    </div>

                    <div className="ai-metrics">
                        <div className="ai-metric">
                            <span className="ai-metric-value">47</span>
                            <span className="ai-metric-label">Mensagens hoje</span>
                        </div>
                        <div className="ai-metric">
                            <span className="ai-metric-value">3</span>
                            <span className="ai-metric-label">Agendamentos</span>
                        </div>
                        <div className="ai-metric">
                            <span className="ai-metric-value">1.2s</span>
                            <span className="ai-metric-label">Tempo médio</span>
                        </div>
                    </div>

                    {/* Risk Alert Example */}
                    <div className="risk-alert">
                        <AlertTriangle size={18} />
                        <div>
                            <strong>Alerta de Risco</strong>
                            <p>1 interação sinalizada para revisão</p>
                        </div>
                    </div>
                </div>

                {/* Pending Payments */}
                <div className="card dashboard-card full-width">
                    <div className="card-header">
                        <h3>Cobranças Pendentes</h3>
                        <button className="btn btn-ghost">Enviar lembretes</button>
                    </div>
                    <table className="table">
                        <thead>
                            <tr>
                                <th>Paciente</th>
                                <th>Data da Sessão</th>
                                <th>Valor</th>
                                <th>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pendingPayments.length === 0 ? (
                                <>
                                    <DemoPaymentRow name="Maria Silva" date="18/01/2026" value="R$ 250" />
                                    <DemoPaymentRow name="João Santos" date="15/01/2026" value="R$ 350" />
                                    <DemoPaymentRow name="Ana Oliveira" date="12/01/2026" value="R$ 250" />
                                </>
                            ) : (
                                pendingPayments.map((apt, index) => (
                                    <tr key={apt.id || index}>
                                        <td>{apt.patient?.fullName}</td>
                                        <td>{format(new Date(apt.scheduledAt), 'dd/MM/yyyy')}</td>
                                        <td>R$ {(apt.price || 0).toLocaleString('pt-BR')}</td>
                                        <td>
                                            <button className="btn btn-ghost btn-sm">Cobrar</button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

// Helper components for demo
function DemoScheduleItem({ time, name, type, status }) {
    return (
        <div className="schedule-item">
            <div className="schedule-time">
                <Clock size={14} />
                {time}
            </div>
            <div className="schedule-content">
                <span className="schedule-patient">{name}</span>
                <span className="schedule-type">{type}</span>
            </div>
            <span className={`badge badge-${getStatusClass(status)}`}>
                {getStatusLabel(status)}
            </span>
        </div>
    );
}

function DemoPaymentRow({ name, date, value }) {
    return (
        <tr>
            <td>{name}</td>
            <td>{date}</td>
            <td>{value}</td>
            <td>
                <button className="btn btn-ghost btn-sm">Cobrar</button>
            </td>
        </tr>
    );
}

// Status helpers
function getStatusClass(status) {
    const map = {
        scheduled: 'info',
        confirmed: 'success',
        completed: 'success',
        cancelled: 'error',
        no_show: 'warning',
    };
    return map[status] || 'info';
}

function getStatusLabel(status) {
    const map = {
        scheduled: 'Agendado',
        confirmed: 'Confirmado',
        completed: 'Concluído',
        cancelled: 'Cancelado',
        no_show: 'Não compareceu',
    };
    return map[status] || status;
}
