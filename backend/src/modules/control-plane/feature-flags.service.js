import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';

/**
 * Feature Flag Service - Section 4 of Specification
 * 
 * Manages feature flags with hierarchical evaluation:
 * 1. Tenant Override (highest priority)
 * 2. Plan-specific
 * 3. Vertical-specific
 * 4. Global (lowest priority)
 */
export class FeatureFlagService {
    /**
     * Check if a feature is enabled for a specific context
     */
    static async isEnabled(flagKey, context = {}) {
        const { tenantId, vertical, planTier } = context;

        // Get the flag definition
        const flag = await prisma.featureFlag.findUnique({
            where: { flagKey },
            include: {
                overrides: tenantId ? {
                    where: { tenantId },
                } : false,
            },
        });

        if (!flag) {
            // Flag doesn't exist - default to disabled
            return false;
        }

        // Check expiration
        if (flag.expirationDate && new Date() > flag.expirationDate) {
            return false;
        }

        // 1. Check tenant override (highest priority)
        if (tenantId && flag.overrides?.length > 0) {
            return flag.overrides[0].isEnabled;
        }

        // 2. Check plan targeting
        if (planTier && flag.targetPlans.length > 0) {
            if (flag.targetPlans.includes(planTier)) {
                return flag.isEnabled;
            }
            // Plan not in target list - flag doesn't apply
            return false;
        }

        // 3. Check vertical targeting
        if (vertical && flag.targetVerticals.length > 0) {
            if (flag.targetVerticals.includes(vertical)) {
                return flag.isEnabled;
            }
            // Vertical not in target list - flag doesn't apply
            return false;
        }

        // 4. Global flag status
        return flag.isEnabled;
    }

    /**
     * Get all flags with their evaluated status for a context
     */
    static async getAllForContext(context = {}) {
        const flags = await prisma.featureFlag.findMany({
            where: {
                OR: [
                    { expirationDate: null },
                    { expirationDate: { gt: new Date() } },
                ],
            },
            orderBy: { flagKey: 'asc' },
        });

        const results = {};
        for (const flag of flags) {
            results[flag.flagKey] = await this.isEnabled(flag.flagKey, context);
        }

        return results;
    }

    /**
     * Create or update a feature flag
     */
    static async upsertFlag(data) {
        return prisma.featureFlag.upsert({
            where: { flagKey: data.flagKey },
            create: {
                flagKey: data.flagKey,
                description: data.description,
                owner: data.owner,
                isEnabled: data.isEnabled ?? false,
                scope: data.scope ?? 'GLOBAL',
                targetVerticals: data.targetVerticals ?? [],
                targetPlans: data.targetPlans ?? [],
                expirationDate: data.expirationDate,
            },
            update: {
                description: data.description,
                owner: data.owner,
                isEnabled: data.isEnabled,
                scope: data.scope,
                targetVerticals: data.targetVerticals,
                targetPlans: data.targetPlans,
                expirationDate: data.expirationDate,
            },
        });
    }

    /**
     * Set a tenant-specific override
     */
    static async setTenantOverride(flagKey, tenantId, isEnabled, reason = null) {
        const flag = await prisma.featureFlag.findUnique({
            where: { flagKey },
        });

        if (!flag) {
            throw ApiError.notFound(`Feature flag '${flagKey}' not found`);
        }

        return prisma.featureOverride.upsert({
            where: {
                flagId_tenantId: {
                    flagId: flag.id,
                    tenantId,
                },
            },
            create: {
                flagId: flag.id,
                tenantId,
                isEnabled,
                reason,
            },
            update: {
                isEnabled,
                reason,
            },
        });
    }

    /**
     * Remove a tenant override
     */
    static async removeTenantOverride(flagKey, tenantId) {
        const flag = await prisma.featureFlag.findUnique({
            where: { flagKey },
        });

        if (!flag) {
            throw ApiError.notFound(`Feature flag '${flagKey}' not found`);
        }

        return prisma.featureOverride.delete({
            where: {
                flagId_tenantId: {
                    flagId: flag.id,
                    tenantId,
                },
            },
        });
    }
}

/**
 * Feature Flags Controller
 */
export const featureFlagsController = {
    /**
     * GET /api/v1/feature-flags
     * Get all feature flags for the current user's context
     */
    getForCurrentUser: asyncHandler(async (req, res) => {
        const context = {
            tenantId: req.user?.tenantId,
            vertical: req.user?.vertical,
            planTier: req.user?.planTier,
        };

        const flags = await FeatureFlagService.getAllForContext(context);

        res.json({ flags });
    }),

    /**
     * GET /api/v1/feature-flags/:key
     * Check a specific flag
     */
    checkFlag: asyncHandler(async (req, res) => {
        const { key } = req.params;
        const context = {
            tenantId: req.user?.tenantId,
            vertical: req.user?.vertical,
            planTier: req.user?.planTier,
        };

        const isEnabled = await FeatureFlagService.isEnabled(key, context);

        res.json({ flagKey: key, isEnabled });
    }),

    /**
     * POST /admin/v1/feature-flags
     * Create or update a feature flag
     */
    upsert: asyncHandler(async (req, res) => {
        const flag = await FeatureFlagService.upsertFlag(req.body);
        res.json(flag);
    }),

    /**
     * POST /admin/v1/feature-flags/:key/overrides
     * Set a tenant override
     */
    setOverride: asyncHandler(async (req, res) => {
        const { key } = req.params;
        const { tenantId, isEnabled, reason } = req.body;

        const override = await FeatureFlagService.setTenantOverride(
            key, tenantId, isEnabled, reason
        );

        res.json(override);
    }),

    /**
     * DELETE /admin/v1/feature-flags/:key/overrides/:tenantId
     * Remove a tenant override
     */
    removeOverride: asyncHandler(async (req, res) => {
        const { key, tenantId } = req.params;

        await FeatureFlagService.removeTenantOverride(key, tenantId);

        res.json({ message: 'Override removed' });
    }),

    /**
     * GET /admin/v1/feature-flags
     * List all flags (admin view)
     */
    listAll: asyncHandler(async (req, res) => {
        const flags = await prisma.featureFlag.findMany({
            include: {
                _count: { select: { overrides: true } },
            },
            orderBy: { flagKey: 'asc' },
        });

        res.json({ flags });
    }),
};

export default FeatureFlagService;
