import { PrismaClient } from '@prisma/client';
import config from './index.js';

// Create a single Prisma instance
const prisma = new PrismaClient({
    log: config.env === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['error'],
});

// Connection test
prisma.$connect()
    .then(() => console.log('📦 Database connected successfully'))
    .catch((err) => console.error('❌ Database connection failed:', err));

// Graceful shutdown
process.on('beforeExit', async () => {
    await prisma.$disconnect();
});

export default prisma;
