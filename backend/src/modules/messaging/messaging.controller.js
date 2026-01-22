import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';
import { SecretaryAgent } from '../psycho/ai-secretary.service.js';
import { TrendyAssistant } from '../beauty/ai-assistant.service.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Messaging Controller - WhatsApp/Telegram Simulation
 */
export const messagingController = {
    /**
     * POST /webhooks/whatsapp
     * Handle incoming WhatsApp messages (simulated)
     */
    handleWhatsAppWebhook: asyncHandler(async (req, res) => {
        const { from, message, tenantId, vertical } = req.body;

        if (!from || !message || !tenantId) {
            throw ApiError.badRequest('Missing required fields: from, message, tenantId');
        }

        const requestId = uuidv4();

        // Get or create conversation
        let conversation = await prisma.conversation.findFirst({
            where: {
                tenantId,
                externalId: from,
                channel: 'whatsapp',
            },
        });

        if (!conversation) {
            conversation = await prisma.conversation.create({
                data: {
                    tenantId,
                    vertical: vertical || 'PSYCHOLOGY',
                    externalId: from,
                    channel: 'whatsapp',
                    context: {},
                },
            });
        }

        // Store incoming message
        await prisma.message.create({
            data: {
                conversationId: conversation.id,
                direction: 'inbound',
                content: message,
                contentType: 'text',
            },
        });

        // Get tenant info
        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
        });

        if (!tenant || tenant.status !== 'ACTIVE') {
            return res.json({
                success: false,
                error: 'Tenant not active',
            });
        }

        // Select AI agent based on vertical
        let aiResponse;
        if (tenant.vertical === 'PSYCHOLOGY') {
            const agent = new SecretaryAgent(tenantId);
            aiResponse = await agent.processMessage(
                message,
                await getPatientContext(tenantId, from),
                { tenantId, requestId, channel: 'whatsapp' }
            );
        } else {
            const agent = new TrendyAssistant(tenantId);
            aiResponse = await agent.processMessage(
                message,
                await getClientContext(tenantId, from),
                { tenantId, requestId, channel: 'whatsapp' }
            );
        }

        // Store outgoing message
        if (aiResponse.success) {
            await prisma.message.create({
                data: {
                    conversationId: conversation.id,
                    direction: 'outbound',
                    content: aiResponse.content,
                    contentType: 'text',
                    wasAiGenerated: true,
                    requestId,
                },
            });
        }

        // Response to webhook
        res.json({
            success: aiResponse.success,
            messageId: requestId,
            response: aiResponse.content,
            riskAlert: aiResponse.riskAlert,
            usage: aiResponse.usage,
            latency: aiResponse.latency,
        });
    }),

    /**
     * GET /webhooks/whatsapp
     * Verification endpoint for webhook setup
     */
    verifyWhatsAppWebhook: asyncHandler(async (req, res) => {
        const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;

        // In production, verify against stored token
        if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
            res.send(challenge);
        } else {
            res.status(403).send('Verification failed');
        }
    }),

    /**
     * POST /api/v1/messaging/simulate
     * Simulate a conversation for testing
     */
    simulateMessage: asyncHandler(async (req, res) => {
        const { message, contactPhone } = req.body;
        const tenantId = req.tenantId;
        const requestId = req.requestId;
        const vertical = req.user.vertical;

        // Get or create conversation for simulation
        let conversation = await prisma.conversation.findFirst({
            where: {
                tenantId,
                externalId: contactPhone,
                channel: 'whatsapp',
            },
        });

        if (!conversation) {
            conversation = await prisma.conversation.create({
                data: {
                    tenantId,
                    vertical,
                    externalId: contactPhone,
                    contactName: 'Test Contact',
                    channel: 'whatsapp',
                    context: {},
                },
            });
        }

        // Store user message
        await prisma.message.create({
            data: {
                conversationId: conversation.id,
                direction: 'inbound',
                content: message,
                contentType: 'text',
            },
        });

        // Generate AI response
        let aiResponse;
        if (vertical === 'PSYCHOLOGY') {
            const agent = new SecretaryAgent(tenantId);
            aiResponse = await agent.processMessage(
                message,
                null,
                { tenantId, requestId, channel: 'whatsapp' }
            );
        } else {
            const agent = new TrendyAssistant(tenantId);
            aiResponse = await agent.processMessage(
                message,
                null,
                { tenantId, requestId, channel: 'whatsapp' }
            );
        }

        // Store AI response
        if (aiResponse.success) {
            await prisma.message.create({
                data: {
                    conversationId: conversation.id,
                    direction: 'outbound',
                    content: aiResponse.content,
                    contentType: 'text',
                    wasAiGenerated: true,
                    requestId,
                },
            });
        }

        res.json({
            conversationId: conversation.id,
            message: aiResponse.content,
            riskAlert: aiResponse.riskAlert,
            usage: aiResponse.usage,
            latency: aiResponse.latency,
        });
    }),

    /**
     * GET /api/v1/messaging/conversations
     * List conversations for tenant
     */
    listConversations: asyncHandler(async (req, res) => {
        const tenantId = req.tenantId;
        const { status, channel } = req.query;

        const where = { tenantId };
        if (status) where.status = status;
        if (channel) where.channel = channel;

        const conversations = await prisma.conversation.findMany({
            where,
            orderBy: { updatedAt: 'desc' },
            include: {
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                },
                _count: { select: { messages: true } },
            },
        });

        res.json({ conversations });
    }),

    /**
     * GET /api/v1/messaging/conversations/:id
     * Get conversation with messages
     */
    getConversation: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;

        const conversation = await prisma.conversation.findFirst({
            where: { id, tenantId },
            include: {
                messages: {
                    orderBy: { createdAt: 'asc' },
                },
            },
        });

        if (!conversation) {
            throw ApiError.notFound('Conversation not found');
        }

        res.json(conversation);
    }),
};

/**
 * Get patient context from phone number (Psychology)
 */
async function getPatientContext(tenantId, phone) {
    const patient = await prisma.patient.findFirst({
        where: { tenantId, phone: { contains: phone.replace(/\D/g, '').slice(-9) } },
        include: {
            appointments: {
                where: { status: { in: ['scheduled', 'confirmed'] } },
                orderBy: { scheduledAt: 'asc' },
                take: 1,
            },
        },
    });

    if (!patient) return null;

    // Get pending payment
    const pendingPayment = await prisma.psychoAppointment.aggregate({
        where: {
            patientId: patient.id,
            status: 'completed',
            isPaid: false,
        },
        _sum: { price: true },
    });

    return {
        patientId: patient.id,
        patientName: patient.fullName,
        nextAppointment: patient.appointments[0]?.scheduledAt?.toLocaleString('pt-PT'),
        pendingPayment: pendingPayment._sum.price,
    };
}

/**
 * Get client context from phone number (Beauty)
 */
async function getClientContext(tenantId, phone) {
    const client = await prisma.beautyClient.findFirst({
        where: { tenantId, phone: { contains: phone.replace(/\D/g, '').slice(-9) } },
        include: {
            appointments: {
                where: { status: { in: ['scheduled', 'confirmed'] } },
                orderBy: { scheduledAt: 'asc' },
                take: 1,
            },
        },
    });

    if (!client) return null;

    return {
        clientId: client.id,
        clientName: client.fullName,
        totalVisits: client.totalVisits,
        preferences: client.notes,
        nextAppointment: client.appointments[0]?.scheduledAt?.toLocaleString('pt-PT'),
    };
}

export default messagingController;
