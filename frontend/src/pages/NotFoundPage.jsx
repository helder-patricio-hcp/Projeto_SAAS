import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export default function NotFoundPage() {
    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '2rem',
        }}>
            <h1 style={{ fontSize: '6rem', margin: 0, color: '#6366f1' }}>404</h1>
            <h2 style={{ marginBottom: '1rem' }}>Página não encontrada</h2>
            <p style={{ color: '#71717a', marginBottom: '2rem' }}>
                A página que procura não existe ou foi movida.
            </p>
            <Link
                to="/"
                className="btn btn-primary-psycho"
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem 1.5rem',
                    background: 'linear-gradient(135deg, #6366f1 0%, #a78bfa 100%)',
                    color: 'white',
                    borderRadius: '8px',
                    textDecoration: 'none',
                }}
            >
                <Home size={18} />
                Voltar ao início
            </Link>
        </div>
    );
}
