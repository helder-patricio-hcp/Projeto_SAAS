import { z } from 'zod';
import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';
import { hashPassword, generateToken } from '../../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Validation Schemas
 */
const provisionTenantSchema = z.object({
    document_number: z.string()
        .min(11)
        .max(18)
        .refine((val) => {
            // CPF: 11 digits, CNPJ: 14 digits
            const cleaned = val.replace(/\D/g, '');
            return cleaned.length === 11 || cleaned.length === 14;
        }, { message: 'Invalid CPF or CNPJ format' }),
    vertical: z.enum(['PSYCHOLOGY', 'BEAUTY']),
    plan_sku: z.string().min(1),
    owner_email: z.string().email(),
    owner_name: z.string().min(2),
    owner_password: z.string().min(8),
    business_name: z.string().optional(),
    observability_tags: z.object({
        cost_center: z.string().optional(),
        region: z.string().optional(),
    }).optional(),
});

/**
 * Plan SKU to tier mapping
 */
const PLAN_TIERS = {
    // Psychology Plans
    'PSYCHO_STARTER': { tier: 'STARTER', quota: 10000 },
    'PSYCHO_PRO': { tier: 'PROFESSIONAL', quota: 50000 },
    'PSYCHO_PRO_AI_UNLIMITED': { tier: 'PREMIUM', quota: 500000 },
    'PSYCHO_ENTERPRISE': { tier: 'ENTERPRISE', quota: 2000000 },

    // Beauty Plans
    'BEAUTY_STARTER': { tier: 'STARTER', quota: 10000 },
    'BEAUTY_PRO': { tier: 'PROFESSIONAL', quota: 50000 },
    'BEAUTY_PREMIUM': { tier: 'PREMIUM', quota: 200000 },
    'BEAUTY_ENTERPRISE': { tier: 'ENTERPRISE', quota: 1000000 },
};

/**
 * Tenant Controller - RF-SaaS-01, RF-SaaS-02, RF-SaaS-03
 */
export const tenantController = {
    /**
     * POST /admin/v1/tenants/provision
     * Provision a new tenant with zero-touch setup
     */
    provision: asyncHandler(async (req, res) => {
        const data = provisionTenantSchema.parse(req.body);
        const logger = req.logger;

        // Clean document number
        const cleanedDoc = data.document_number.replace(/\D/g, '');
        const documentType = cleanedDoc.length === 11 ? 'CPF' : 'CNPJ';

        // RF-SaaS-02: Check for existing tenant with same document
        const existingTenant = await prisma.tenant.findFirst({
            where: {
                documentNumber: cleanedDoc,
                vertical: data.vertical,
                status: { notIn: ['CANCELLED'] },
            },
        });

        if (existingTenant) {
            throw ApiError.conflict(
                `A ${data.vertical} subscription already exists for this ${documentType}`,
                'DUPLICATE_SUBSCRIPTION'
            );
        }

        // Get plan configuration
        const planConfig = PLAN_TIERS[data.plan_sku];
        if (!planConfig) {
            throw ApiError.badRequest(`Invalid plan SKU: ${data.plan_sku}`, 'INVALID_PLAN');
        }

        // Generate unique schema name
        const schemaName = `tenant_${data.vertical.toLowerCase()}_${uuidv4().split('-')[0]}`;

        // Calculate quota reset date (first of next month)
        const now = new Date();
        const quotaResetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        logger.info('Provisioning new tenant', {
            vertical: data.vertical,
            plan: data.plan_sku,
            documentType,
        });

        // Create tenant with owner user in a transaction
        const result = await prisma.$transaction(async (tx) => {
            // Create tenant
            const tenant = await tx.tenant.create({
                data: {
                    documentNumber: cleanedDoc,
                    documentType,
                    businessName: data.business_name,
                    vertical: data.vertical,
                    status: 'PROVISIONING',
                    schemaName,
                    planSku: data.plan_sku,
                    planTier: planConfig.tier,
                    aiQuotaLimit: planConfig.quota,
                    aiQuotaUsed: 0,
                    quotaResetDate,
                    costCenter: data.observability_tags?.cost_center,
                    region: data.observability_tags?.region || 'br-southeast',
                },
            });

            // Create owner user
            const hashedPassword = await hashPassword(data.owner_password);
            const user = await tx.user.create({
                data: {
                    tenantId: tenant.id,
                    email: data.owner_email,
                    passwordHash: hashedPassword,
                    fullName: data.owner_name,
                    role: 'owner',
                },
            });

            return { tenant, user };
        });

        // TODO: Trigger Infrastructure as Code pipeline (Terraform)
        // await triggerProvisioningPipeline(result.tenant.id, schemaName);

        // Update status to ACTIVE (in production, this would be done by the IaC pipeline)
        await prisma.tenant.update({
            where: { id: result.tenant.id },
            data: { status: 'ACTIVE' },
        });

        logger.info('Tenant provisioned successfully', {
            tenantId: result.tenant.id,
        });

        // Generate initial auth token for owner
        const token = generateToken({
            userId: result.user.id,
            tenantId: result.tenant.id,
        });

        res.status(201).json({
            tenant_id: result.tenant.id,
            status: 'ACTIVE', // Would be PROVISIONING in production
            ai_quota_limit: planConfig.quota,
            monitoring_dashboard_url: `https://ops.plataforma.com/dash/tenant/${result.tenant.id}`,
            auth_token: token,
        });
    }),

    /**
     * GET /admin/v1/tenants/:id
     * Get tenant details
     */
    getById: asyncHandler(async (req, res) => {
        const { id } = req.params;

        const tenant = await prisma.tenant.findUnique({
            where: { id },
            include: {
                users: {
                    select: {
                        id: true,
                        email: true,
                        fullName: true,
                        role: true,
                        isActive: true,
                        lastLoginAt: true,
                    },
                },
                _count: {
                    select: {
                        aiUsageLogs: true,
                        auditLogs: true,
                    },
                },
            },
        });

        if (!tenant) {
            throw ApiError.notFound('Tenant not found');
        }

        res.json({
            id: tenant.id,
            document_number: tenant.documentNumber,
            document_type: tenant.documentType,
            business_name: tenant.businessName,
            vertical: tenant.vertical,
            status: tenant.status,
            plan: {
                sku: tenant.planSku,
                tier: tenant.planTier,
            },
            ai_quota: {
                limit: tenant.aiQuotaLimit,
                used: tenant.aiQuotaUsed,
                remaining: tenant.aiQuotaLimit - tenant.aiQuotaUsed,
                reset_date: tenant.quotaResetDate,
            },
            observability: {
                cost_center: tenant.costCenter,
                region: tenant.region,
                total_ai_requests: tenant._count.aiUsageLogs,
                total_audit_entries: tenant._count.auditLogs,
            },
            users: tenant.users,
            created_at: tenant.createdAt,
            updated_at: tenant.updatedAt,
        });
    }),

    /**
     * POST /admin/v1/tenants/:id/suspend
     * Suspend tenant (Kill Switch) - RF-SaaS-03
     */
    suspend: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { reason } = req.body;

        const tenant = await prisma.tenant.update({
            where: { id },
            data: {
                status: 'SUSPENDED',
                suspendedAt: new Date(),
            },
        });

        req.logger.warn('Tenant suspended', {
            tenantId: id,
            reason,
        });

        res.json({
            id: tenant.id,
            status: 'SUSPENDED',
            suspended_at: tenant.suspendedAt,
            message: 'Tenant has been suspended. All API access is blocked.',
        });
    }),

    /**
     * POST /admin/v1/tenants/:id/reactivate
     * Reactivate suspended tenant
     */
    reactivate: asyncHandler(async (req, res) => {
        const { id } = req.params;

        const tenant = await prisma.tenant.update({
            where: { id },
            data: {
                status: 'ACTIVE',
                suspendedAt: null,
            },
        });

        req.logger.info('Tenant reactivated', { tenantId: id });

        res.json({
            id: tenant.id,
            status: 'ACTIVE',
            message: 'Tenant has been reactivated.',
        });
    }),

    /**
     * GET /admin/v1/tenants
     * List all tenants with pagination
     */
    list: asyncHandler(async (req, res) => {
        const { page = 1, limit = 20, vertical, status } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const where = {};
        if (vertical) where.vertical = vertical;
        if (status) where.status = status;

        const [tenants, total] = await Promise.all([
            prisma.tenant.findMany({
                where,
                skip,
                take: parseInt(limit),
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    documentNumber: true,
                    documentType: true,
                    businessName: true,
                    vertical: true,
                    status: true,
                    planSku: true,
                    planTier: true,
                    aiQuotaLimit: true,
                    aiQuotaUsed: true,
                    createdAt: true,
                },
            }),
            prisma.tenant.count({ where }),
        ]);

        res.json({
            data: tenants,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit)),
            },
        });
    }),
};

export default tenantController;
