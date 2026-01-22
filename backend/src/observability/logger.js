import winston from 'winston';
import config from '../config/index.js';

// PII fields to redact (RF-Obs-07: Sanitização de Logs)
const PII_PATTERNS = [
    /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, // CPF
    /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, // CNPJ
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, // Email
    /\b(?:\+?55)?\s*\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4}\b/g, // Phone BR
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, // Credit card
];

const REDACTION_TEXT = '[REDACTED]';

/**
 * Redact PII from log messages
 */
function redactPII(message) {
    if (typeof message !== 'string') {
        try {
            message = JSON.stringify(message);
        } catch {
            return message;
        }
    }

    let redacted = message;
    for (const pattern of PII_PATTERNS) {
        redacted = redacted.replace(pattern, REDACTION_TEXT);
    }
    return redacted;
}

/**
 * Custom format that redacts PII and adds request context
 */
const safeFormat = winston.format((info) => {
    // Redact message
    if (info.message) {
        info.message = redactPII(info.message);
    }

    // Redact any additional data
    if (info.data) {
        info.data = redactPII(JSON.stringify(info.data));
    }

    return info;
});

/**
 * Create logger instance
 */
const logger = winston.createLogger({
    level: config.observability.logLevel,
    format: winston.format.combine(
        safeFormat(),
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
        winston.format.errors({ stack: true }),
        winston.format.json()
    ),
    defaultMeta: {
        service: 'saas-platform',
        environment: config.env,
    },
    transports: [
        // Console output
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.printf(({ timestamp, level, message, requestId, tenantId, ...meta }) => {
                    const reqInfo = requestId ? ` [${requestId}]` : '';
                    const tenantInfo = tenantId ? ` (tenant:${tenantId})` : '';
                    const metaStr = Object.keys(meta).length > 2 ? ` ${JSON.stringify(meta)}` : '';
                    return `${timestamp} ${level}${reqInfo}${tenantInfo}: ${message}${metaStr}`;
                })
            ),
        }),
    ],
});

// Add file transport in production
if (config.env === 'production') {
    logger.add(
        new winston.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            maxsize: 5242880, // 5MB
            maxFiles: 5,
        })
    );
    logger.add(
        new winston.transports.File({
            filename: 'logs/combined.log',
            maxsize: 5242880,
            maxFiles: 5,
        })
    );
}

/**
 * Create a child logger with request context
 */
export function createRequestLogger(requestId, tenantId = null) {
    return logger.child({ requestId, tenantId });
}

export default logger;
