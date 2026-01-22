import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import config from './config/index.js';
import logger from './observability/logger.js';
import { tracingMiddleware } from './observability/tracing.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import routes from './routes/index.js';

// Create Express app
const app = express();

// ===========================================
// SECURITY MIDDLEWARE
// ===========================================

// Helmet for security headers
app.use(helmet());

// CORS configuration
app.use(cors({
    origin: config.env === 'production'
        ? ['https://app.plataforma.com', 'https://admin.plataforma.com']
        : '*',
    credentials: true,
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests,
    message: {
        error: 'Too many requests',
        code: 'RATE_LIMITED',
        message: 'You have exceeded the rate limit. Please try again later.',
    },
});
app.use('/api/', limiter);

// ===========================================
// BODY PARSING
// ===========================================

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ===========================================
// OBSERVABILITY
// ===========================================

// Request tracing (RF-Obs-06)
app.use(tracingMiddleware);

// ===========================================
// HEALTH CHECK
// ===========================================

app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        environment: config.env,
        version: process.env.npm_package_version || '1.0.0',
    });
});

app.get('/ready', async (req, res) => {
    try {
        // Check database connectivity
        const { default: prisma } = await import('./config/database.js');
        await prisma.$queryRaw`SELECT 1`;

        res.json({
            status: 'ready',
            database: 'connected',
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        res.status(503).json({
            status: 'not ready',
            database: 'disconnected',
            error: error.message,
        });
    }
});

// ===========================================
// API ROUTES
// ===========================================

app.use(routes);

// ===========================================
// ERROR HANDLING
// ===========================================

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

// ===========================================
// SERVER START
// ===========================================

const PORT = config.port;

app.listen(PORT, () => {
    logger.info(`🚀 Server started on port ${PORT}`, {
        environment: config.env,
        port: PORT,
    });

    console.log(`
╔════════════════════════════════════════════════════════════════╗
║                                                                ║
║   🏥 SaaS Multi-Vertical Platform                              ║
║                                                                ║
║   📍 Health Check:  http://localhost:${PORT}/health              ║
║   📍 API Base:      http://localhost:${PORT}/api/v1              ║
║   📍 Admin API:     http://localhost:${PORT}/admin/v1            ║
║                                                                ║
║   Verticals:                                                   ║
║   • PsychoManager (Psychology) - /api/v1/psycho/*              ║
║   • BeautyBoss (Beauty)        - /api/v1/beauty/*              ║
║                                                                ║
║   Environment: ${config.env.padEnd(45)}║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝
  `);
});

export default app;
