/**
 * Async route handler wrapper
 * Catches errors and passes to error middleware
 */
export function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

/**
 * Custom API Error class
 */
export class ApiError extends Error {
    constructor(statusCode, message, code = null, details = null) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        this.isOperational = true;
    }

    static badRequest(message, code = 'BAD_REQUEST', details = null) {
        return new ApiError(400, message, code, details);
    }

    static unauthorized(message = 'Unauthorized', code = 'UNAUTHORIZED') {
        return new ApiError(401, message, code);
    }

    static forbidden(message = 'Forbidden', code = 'FORBIDDEN') {
        return new ApiError(403, message, code);
    }

    static notFound(message = 'Resource not found', code = 'NOT_FOUND') {
        return new ApiError(404, message, code);
    }

    static conflict(message, code = 'CONFLICT') {
        return new ApiError(409, message, code);
    }

    static quotaExceeded(message = 'Quota exceeded', code = 'QUOTA_EXCEEDED') {
        return new ApiError(429, message, code);
    }

    static internal(message = 'Internal server error', code = 'INTERNAL_ERROR') {
        return new ApiError(500, message, code);
    }
}

/**
 * Error handling middleware
 */
export function errorHandler(err, req, res, next) {
    // Log error
    req.logger?.error('Error occurred', {
        error: err.message,
        stack: err.stack,
        code: err.code,
    });

    // Handle known API errors
    if (err instanceof ApiError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
            details: err.details,
            requestId: req.requestId,
        });
    }

    // Handle Prisma errors
    if (err.code?.startsWith('P')) {
        const prismaError = handlePrismaError(err);
        return res.status(prismaError.statusCode).json({
            error: prismaError.message,
            code: prismaError.code,
            requestId: req.requestId,
        });
    }

    // Handle validation errors (Zod)
    if (err.name === 'ZodError') {
        return res.status(400).json({
            error: 'Validation failed',
            code: 'VALIDATION_ERROR',
            details: err.errors,
            requestId: req.requestId,
        });
    }

    // Unknown error - don't leak details in production
    const statusCode = err.statusCode || 500;
    const message = process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message;

    res.status(statusCode).json({
        error: message,
        code: 'INTERNAL_ERROR',
        requestId: req.requestId,
    });
}

/**
 * Handle Prisma-specific errors
 */
function handlePrismaError(err) {
    switch (err.code) {
        case 'P2002':
            return {
                statusCode: 409,
                message: 'A record with this value already exists',
                code: 'DUPLICATE_ENTRY',
            };
        case 'P2025':
            return {
                statusCode: 404,
                message: 'Record not found',
                code: 'NOT_FOUND',
            };
        case 'P2003':
            return {
                statusCode: 400,
                message: 'Invalid relation reference',
                code: 'INVALID_REFERENCE',
            };
        default:
            return {
                statusCode: 500,
                message: 'Database error',
                code: 'DATABASE_ERROR',
            };
    }
}

/**
 * 404 handler for undefined routes
 */
export function notFoundHandler(req, res) {
    res.status(404).json({
        error: 'Endpoint not found',
        code: 'NOT_FOUND',
        path: req.path,
        requestId: req.requestId,
    });
}
