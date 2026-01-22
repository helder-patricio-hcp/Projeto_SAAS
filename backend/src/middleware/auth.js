import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import config from '../config/index.js';
import prisma from '../config/database.js';

/**
 * Hash password
 */
export async function hashPassword(password) {
    return bcrypt.hash(password, 12);
}

/**
 * Compare password with hash
 */
export async function comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
}

/**
 * Generate JWT token
 */
export function generateToken(payload) {
    return jwt.sign(payload, config.jwt.secret, {
        expiresIn: config.jwt.expiresIn,
    });
}

/**
 * Verify JWT token
 */
export function verifyToken(token) {
    return jwt.verify(token, config.jwt.secret);
}

/**
 * Authentication Middleware
 */
export async function authMiddleware(req, res, next) {
    try {
        // Get token from header
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'No token provided',
            });
        }

        const token = authHeader.split(' ')[1];

        // Verify token
        const decoded = verifyToken(token);

        // Get user and tenant
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            include: {
                tenant: {
                    select: {
                        id: true,
                        vertical: true,
                        status: true,
                        planTier: true,
                        aiQuotaLimit: true,
                        aiQuotaUsed: true,
                    },
                },
            },
        });

        if (!user || !user.isActive) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'User not found or inactive',
            });
        }

        // Check tenant status (RF-SaaS-03: Kill Switch)
        if (user.tenant.status === 'SUSPENDED') {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Your subscription is suspended. Please update your payment method.',
                code: 'TENANT_SUSPENDED',
            });
        }

        if (user.tenant.status === 'CANCELLED') {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Your subscription has been cancelled.',
                code: 'TENANT_CANCELLED',
            });
        }

        // Attach user and tenant to request
        req.user = {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
            tenantId: user.tenant.id,
            vertical: user.tenant.vertical,
            planTier: user.tenant.planTier,
        };

        req.tenantId = user.tenant.id;

        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Invalid or expired token',
            });
        }

        req.logger?.error('Authentication error', { error: error.message });
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Authentication failed',
        });
    }
}

/**
 * Role-based access control middleware
 */
export function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Authentication required',
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Insufficient permissions',
            });
        }

        next();
    };
}

/**
 * Vertical access control middleware
 */
export function requireVertical(...allowedVerticals) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Authentication required',
            });
        }

        if (!allowedVerticals.includes(req.user.vertical)) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Access not allowed for your vertical',
            });
        }

        next();
    };
}

/**
 * Admin-only middleware (for Control Plane)
 */
export function adminOnly(req, res, next) {
    const adminKey = req.headers['x-admin-key'];

    // In production, use a secure admin authentication system
    if (config.env === 'production' && !adminKey) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Admin access required',
        });
    }

    next();
}
