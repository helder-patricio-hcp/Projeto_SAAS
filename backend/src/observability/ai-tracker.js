import prisma from '../config/database.js';
import config from '../config/index.js';

/**
 * AI Usage Tracker - RF-Obs-01: Rastreio de Consumo de Tokens por Tenant
 * 
 * Records token usage, latency, and quality metrics for each AI interaction.
 */
export class AIUsageTracker {
    /**
     * Record AI usage for a request
     */
    static async record({
        tenantId,
        requestId,
        vertical,
        inputTokens,
        outputTokens,
        ttftMs,
        totalLatencyMs,
        agentType,
        channel,
        sentimentScore = null,
        wasHandoff = false,
    }) {
        const totalTokens = inputTokens + outputTokens;

        // Record usage log
        const usageLog = await prisma.aIUsageLog.create({
            data: {
                tenantId,
                requestId,
                vertical,
                inputTokens,
                outputTokens,
                totalTokens,
                ttftMs,
                totalLatencyMs,
                agentType,
                channel,
                sentimentScore,
                wasHandoff,
            },
        });

        // Update tenant quota usage
        await prisma.tenant.update({
            where: { id: tenantId },
            data: {
                aiQuotaUsed: { increment: totalTokens },
            },
        });

        // Check for alerts
        await this.checkAlerts(tenantId, totalLatencyMs, channel);

        return usageLog;
    }

    /**
     * Check if tenant has exceeded quota
     */
    static async checkQuota(tenantId) {
        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
                aiQuotaLimit: true,
                aiQuotaUsed: true,
                status: true,
            },
        });

        if (!tenant) {
            throw new Error('Tenant not found');
        }

        const usagePercentage = (tenant.aiQuotaUsed / tenant.aiQuotaLimit) * 100;

        return {
            isExceeded: tenant.aiQuotaUsed >= tenant.aiQuotaLimit,
            usagePercentage: Math.round(usagePercentage * 100) / 100,
            remaining: Math.max(0, tenant.aiQuotaLimit - tenant.aiQuotaUsed),
            limit: tenant.aiQuotaLimit,
            used: tenant.aiQuotaUsed,
        };
    }

    /**
     * Check for latency alerts - RF-Obs-02
     */
    static async checkAlerts(tenantId, latencyMs, channel) {
        // Alert if WhatsApp response exceeds 5s
        if (channel === 'whatsapp' && latencyMs > 5000) {
            console.warn(`⚠️ ALERT: WhatsApp latency exceeded 5s for tenant ${tenantId}: ${latencyMs}ms`);
            // TODO: Send push notification / Slack alert
        }

        // Alert if any response exceeds configured max
        if (latencyMs > config.ai.maxLatencyMs) {
            console.warn(`⚠️ ALERT: AI latency exceeded ${config.ai.maxLatencyMs}ms: ${latencyMs}ms`);
        }
    }

    /**
     * Get usage summary for a tenant
     */
    static async getTenantUsageSummary(tenantId, startDate, endDate) {
        const usage = await prisma.aIUsageLog.aggregate({
            where: {
                tenantId,
                createdAt: {
                    gte: startDate,
                    lte: endDate,
                },
            },
            _sum: {
                inputTokens: true,
                outputTokens: true,
                totalTokens: true,
            },
            _avg: {
                totalLatencyMs: true,
                ttftMs: true,
            },
            _count: true,
        });

        const handoffs = await prisma.aIUsageLog.count({
            where: {
                tenantId,
                createdAt: { gte: startDate, lte: endDate },
                wasHandoff: true,
            },
        });

        return {
            totalRequests: usage._count,
            totalTokens: usage._sum.totalTokens || 0,
            inputTokens: usage._sum.inputTokens || 0,
            outputTokens: usage._sum.outputTokens || 0,
            avgLatencyMs: Math.round(usage._avg.totalLatencyMs || 0),
            avgTtftMs: Math.round(usage._avg.ttftMs || 0),
            fallbackRate: usage._count > 0 ? (handoffs / usage._count) * 100 : 0,
        };
    }

    /**
     * Sample interactions for quality audit - RF-Obs-03
     */
    static shouldSampleForAudit() {
        return Math.random() < config.ai.samplingRate;
    }

    /**
     * Reset quota for all tenants (run monthly via cron)
     */
    static async resetMonthlyQuotas() {
        const now = new Date();
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        await prisma.tenant.updateMany({
            data: {
                aiQuotaUsed: 0,
                quotaResetDate: nextMonth,
            },
        });

        console.log(`✅ Reset AI quotas for all tenants. Next reset: ${nextMonth.toISOString()}`);
    }
}

export default AIUsageTracker;
