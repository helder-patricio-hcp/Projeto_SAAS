import { v4 as uuidv4 } from 'uuid';
import { createRequestLogger } from './logger.js';

/**
 * Tracing Middleware - RF-Obs-06: Trace ID Universal
 * 
 * Generates or propagates X-Request-ID for distributed tracing
 * across all microservices, LLM calls, and database operations.
 */
export function tracingMiddleware(req, res, next) {
    // Get or generate Request ID
    const requestId = req.headers['x-request-id'] || uuidv4();

    // Attach to request and response
    req.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);

    // Extract tenant context if present (from JWT or header)
    const tenantId = req.headers['x-tenant-id'] || req.user?.tenantId || null;
    req.tenantId = tenantId;

    // Create scoped logger for this request
    req.logger = createRequestLogger(requestId, tenantId);

    // Log request start
    const startTime = Date.now();
    req.logger.info(`➡️ ${req.method} ${req.path}`, {
        method: req.method,
        path: req.path,
        query: Object.keys(req.query).length > 0 ? req.query : undefined,
        userAgent: req.headers['user-agent'],
        ip: req.ip,
    });

    // Log response when finished
    res.on('finish', () => {
        const duration = Date.now() - startTime;
        const logLevel = res.statusCode >= 400 ? 'warn' : 'info';

        req.logger[logLevel](`⬅️ ${req.method} ${req.path} ${res.statusCode}`, {
            statusCode: res.statusCode,
            durationMs: duration,
        });

        // Alert if response is slow (RNF-02 compliance)
        if (duration > 1500 && req.path.includes('/dashboard')) {
            req.logger.warn(`⚠️ Slow dashboard response: ${duration}ms (target: <1500ms)`);
        }
    });

    next();
}

/**
 * Get tracing context for downstream calls
 */
export function getTracingHeaders(req) {
    return {
        'X-Request-ID': req.requestId,
        'X-Tenant-ID': req.tenantId,
        'X-Vertical-ID': req.user?.vertical,
    };
}

/**
 * Metrics collector for request performance
 */
export const metrics = {
    requestCount: new Map(),
    requestLatency: new Map(),

    recordRequest(path, method, statusCode, durationMs) {
        const key = `${method}:${path}:${statusCode}`;
        this.requestCount.set(key, (this.requestCount.get(key) || 0) + 1);

        const latencies = this.requestLatency.get(key) || [];
        latencies.push(durationMs);
        // Keep only last 1000 samples
        if (latencies.length > 1000) latencies.shift();
        this.requestLatency.set(key, latencies);
    },

    getP95Latency(path, method, statusCode) {
        const key = `${method}:${path}:${statusCode}`;
        const latencies = this.requestLatency.get(key) || [];
        if (latencies.length === 0) return 0;

        const sorted = [...latencies].sort((a, b) => a - b);
        const index = Math.floor(sorted.length * 0.95);
        return sorted[index];
    },

    getMetricsSummary() {
        const summary = {};
        for (const [key, count] of this.requestCount) {
            summary[key] = {
                count,
                p95LatencyMs: this.getP95Latency(...key.split(':')),
            };
        }
        return summary;
    },
};
