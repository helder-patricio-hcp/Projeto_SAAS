import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../services/store';
import { Brain, Sparkles, Eye, EyeOff, AlertCircle } from 'lucide-react';
import './LoginPage.css';

export default function LoginPage() {
    const [vertical, setVertical] = useState('PSYCHOLOGY');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const { setAuth } = useAuthStore();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            // For demo purposes, create a mock login
            // In production, this would call the API
            const mockUser = {
                id: 'user-123',
                email,
                fullName: email.split('@')[0],
                role: 'owner',
                vertical,
                tenantId: 'tenant-123',
                planTier: 'PROFESSIONAL',
            };

            const mockToken = 'mock-jwt-token-' + Date.now();

            setAuth(mockUser, mockToken);

            // Redirect based on vertical
            if (vertical === 'PSYCHOLOGY') {
                navigate('/psycho');
            } else {
                navigate('/beauty');
            }
        } catch (err) {
            setError(err.message || 'Failed to login');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-page">
            {/* Background decoration */}
            <div className="login-bg">
                <div className="login-bg-gradient" />
                <div className="login-bg-pattern" />
            </div>

            {/* Login Card */}
            <div className="login-card">
                {/* Vertical Selector */}
                <div className="vertical-selector">
                    <button
                        className={`vertical-btn ${vertical === 'PSYCHOLOGY' ? 'active psycho' : ''}`}
                        onClick={() => setVertical('PSYCHOLOGY')}
                    >
                        <Brain size={24} />
                        <span>PsychoManager</span>
                    </button>
                    <button
                        className={`vertical-btn ${vertical === 'BEAUTY' ? 'active beauty' : ''}`}
                        onClick={() => setVertical('BEAUTY')}
                    >
                        <Sparkles size={24} />
                        <span>BeautyBoss</span>
                    </button>
                </div>

                {/* Header */}
                <div className="login-header">
                    <h1>Bem-vindo de volta</h1>
                    <p>Faça login para aceder à sua conta</p>
                </div>

                {/* Error Alert */}
                {error && (
                    <div className="login-error">
                        <AlertCircle size={18} />
                        <span>{error}</span>
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="login-form">
                    <div className="form-group">
                        <label htmlFor="email" className="label">Email</label>
                        <input
                            id="email"
                            type="email"
                            className={`input ${vertical === 'BEAUTY' ? 'input-beauty' : ''}`}
                            placeholder="seu@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password" className="label">Palavra-passe</label>
                        <div className="password-wrapper">
                            <input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                className={`input ${vertical === 'BEAUTY' ? 'input-beauty' : ''}`}
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <div className="form-actions">
                        <label className="checkbox-wrapper">
                            <input type="checkbox" />
                            <span>Lembrar-me</span>
                        </label>
                        <a href="#" className="forgot-link">Esqueceu a palavra-passe?</a>
                    </div>

                    <button
                        type="submit"
                        className={`btn login-btn ${vertical === 'PSYCHOLOGY' ? 'btn-primary-psycho' : 'btn-primary-beauty'}`}
                        disabled={isLoading}
                    >
                        {isLoading ? 'A entrar...' : 'Entrar'}
                    </button>
                </form>

                {/* Footer */}
                <div className="login-footer">
                    <p>Não tem conta? <a href="#">Criar conta</a></p>
                </div>
            </div>

            {/* Demo credentials hint */}
            <div className="demo-hint">
                <p>💡 Para demo, use qualquer email e password</p>
            </div>
        </div>
    );
}
