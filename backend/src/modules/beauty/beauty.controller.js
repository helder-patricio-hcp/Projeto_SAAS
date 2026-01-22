import { z } from 'zod';
import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';

/**
 * Validation Schemas
 */
const createClientSchema = z.object({
    fullName: z.string().min(2),
    phone: z.string().min(10),
    email: z.string().email().optional(),
    notes: z.string().optional(),
});

const createServiceSchema = z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    durationMinutes: z.number().min(5).max(480),
    price: z.number().min(0),
});

const createAppointmentSchema = z.object({
    clientId: z.string().uuid(),
    scheduledAt: z.string().datetime(),
    serviceIds: z.array(z.string().uuid()).min(1),
    notes: z.string().optional(),
});

/**
 * Beauty Client Controller
 */
export const beautyClientController = {
    /**
     * POST /api/v1/beauty/clients
     */
    create: asyncHandler(async (req, res) => {
        const data = createClientSchema.parse(req.body);
        const tenantId = req.tenantId;

        const client = await prisma.beautyClient.create({
            data: {
                tenantId,
                fullName: data.fullName,
                phone: data.phone,
                email: data.email,
                notes: data.notes,
            },
        });

        res.status(201).json(client);
    }),

    /**
     * GET /api/v1/beauty/clients
     */
    list: asyncHandler(async (req, res) => {
        const { search, page = 1, limit = 20 } = req.query;
        const tenantId = req.tenantId;

        const where = { tenantId };
        if (search) {
            where.OR = [
                { fullName: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
            ];
        }

        const [clients, total] = await Promise.all([
            prisma.beautyClient.findMany({
                where,
                skip: (parseInt(page) - 1) * parseInt(limit),
                take: parseInt(limit),
                orderBy: { fullName: 'asc' },
            }),
            prisma.beautyClient.count({ where }),
        ]);

        res.json({ data: clients, pagination: { page: parseInt(page), limit: parseInt(limit), total } });
    }),

    /**
     * GET /api/v1/beauty/clients/:id
     */
    getById: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;

        const client = await prisma.beautyClient.findFirst({
            where: { id, tenantId },
            include: {
                appointments: {
                    orderBy: { scheduledAt: 'desc' },
                    take: 10,
                    include: {
                        services: { include: { service: true } },
                    },
                },
            },
        });

        if (!client) throw ApiError.notFound('Client not found');

        res.json(client);
    }),

    /**
     * PATCH /api/v1/beauty/clients/:id
     */
    update: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;
        const { fullName, phone, email, notes } = req.body;

        const client = await prisma.beautyClient.update({
            where: { id },
            data: {
                ...(fullName && { fullName }),
                ...(phone && { phone }),
                ...(email !== undefined && { email }),
                ...(notes !== undefined && { notes }),
            },
        });

        res.json(client);
    }),
};

/**
 * Beauty Service Controller
 */
export const beautyServiceController = {
    /**
     * POST /api/v1/beauty/services
     */
    create: asyncHandler(async (req, res) => {
        const data = createServiceSchema.parse(req.body);
        const tenantId = req.tenantId;

        const service = await prisma.beautyService.create({
            data: {
                tenantId,
                name: data.name,
                description: data.description,
                durationMinutes: data.durationMinutes,
                price: data.price,
            },
        });

        res.status(201).json(service);
    }),

    /**
     * GET /api/v1/beauty/services
     */
    list: asyncHandler(async (req, res) => {
        const tenantId = req.tenantId;
        const { active } = req.query;

        const where = { tenantId };
        if (active !== undefined) where.isActive = active === 'true';

        const services = await prisma.beautyService.findMany({
            where,
            orderBy: { name: 'asc' },
        });

        res.json({ services });
    }),

    /**
     * PATCH /api/v1/beauty/services/:id
     */
    update: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { name, description, durationMinutes, price, isActive } = req.body;

        const service = await prisma.beautyService.update({
            where: { id },
            data: {
                ...(name && { name }),
                ...(description !== undefined && { description }),
                ...(durationMinutes && { durationMinutes }),
                ...(price !== undefined && { price }),
                ...(isActive !== undefined && { isActive }),
            },
        });

        res.json(service);
    }),
};

/**
 * Beauty Appointment Controller - RF-Bea-01, RF-Bea-03
 */
export const beautyAppointmentController = {
    /**
     * POST /api/v1/beauty/appointments
     * Create appointment with smart slot calculation
     */
    create: asyncHandler(async (req, res) => {
        const data = createAppointmentSchema.parse(req.body);
        const tenantId = req.tenantId;

        // Get services and calculate total duration/price - RF-Bea-01
        const services = await prisma.beautyService.findMany({
            where: { id: { in: data.serviceIds }, tenantId, isActive: true },
        });

        if (services.length !== data.serviceIds.length) {
            throw ApiError.badRequest('One or more services not found or inactive');
        }

        const totalDuration = services.reduce((sum, s) => sum + s.durationMinutes, 0);
        const totalPrice = services.reduce((sum, s) => sum + s.price, 0);

        // Check client exists
        const client = await prisma.beautyClient.findFirst({
            where: { id: data.clientId, tenantId },
        });

        if (!client) throw ApiError.notFound('Client not found');

        // Create appointment with services in transaction
        const appointment = await prisma.$transaction(async (tx) => {
            const apt = await tx.beautyAppointment.create({
                data: {
                    tenantId,
                    clientId: data.clientId,
                    scheduledAt: new Date(data.scheduledAt),
                    totalDuration,
                    totalPrice,
                },
            });

            // Link services
            await tx.beautyAppointmentService.createMany({
                data: services.map(s => ({
                    appointmentId: apt.id,
                    serviceId: s.id,
                    price: s.price,
                    duration: s.durationMinutes,
                })),
            });

            return apt;
        });

        // Get full appointment with services
        const result = await prisma.beautyAppointment.findUnique({
            where: { id: appointment.id },
            include: {
                client: { select: { id: true, fullName: true, phone: true } },
                services: { include: { service: { select: { id: true, name: true } } } },
            },
        });

        res.status(201).json({
            ...result,
            formattedDuration: formatDuration(totalDuration),
        });
    }),

    /**
     * GET /api/v1/beauty/appointments
     */
    list: asyncHandler(async (req, res) => {
        const { startDate, endDate, status, clientId } = req.query;
        const tenantId = req.tenantId;

        const where = { tenantId };

        if (startDate && endDate) {
            where.scheduledAt = {
                gte: new Date(startDate),
                lte: new Date(endDate),
            };
        }

        if (status) where.status = status;
        if (clientId) where.clientId = clientId;

        const appointments = await prisma.beautyAppointment.findMany({
            where,
            orderBy: { scheduledAt: 'asc' },
            include: {
                client: { select: { id: true, fullName: true, phone: true } },
                services: { include: { service: { select: { id: true, name: true } } } },
            },
        });

        res.json({ appointments });
    }),

    /**
     * GET /api/v1/beauty/appointments/today
     */
    getToday: asyncHandler(async (req, res) => {
        const tenantId = req.tenantId;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const appointments = await prisma.beautyAppointment.findMany({
            where: {
                tenantId,
                scheduledAt: { gte: today, lt: tomorrow },
            },
            orderBy: { scheduledAt: 'asc' },
            include: {
                client: { select: { id: true, fullName: true, phone: true } },
                services: { include: { service: { select: { id: true, name: true } } } },
            },
        });

        // Calculate totals
        const totalRevenue = appointments.filter(a => a.status !== 'cancelled').reduce((sum, a) => sum + a.totalPrice, 0);

        res.json({
            date: today.toISOString().split('T')[0],
            count: appointments.length,
            totalRevenue,
            appointments,
        });
    }),

    /**
     * PATCH /api/v1/beauty/appointments/:id/status
     */
    updateStatus: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { status } = req.body;

        const appointment = await prisma.beautyAppointment.update({
            where: { id },
            data: { status },
        });

        // Update client stats if completed
        if (status === 'completed') {
            await prisma.beautyClient.update({
                where: { id: appointment.clientId },
                data: {
                    totalVisits: { increment: 1 },
                    totalSpent: { increment: appointment.totalPrice },
                },
            });
        }

        res.json(appointment);
    }),

    /**
     * POST /api/v1/beauty/appointments/:id/payment - RF-Bea-03
     */
    recordPayment: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { paymentMethod } = req.body;

        const appointment = await prisma.beautyAppointment.update({
            where: { id },
            data: {
                isPaid: true,
                paidAt: new Date(),
                paymentMethod,
                status: 'completed',
            },
        });

        // Update client stats
        await prisma.beautyClient.update({
            where: { id: appointment.clientId },
            data: {
                totalVisits: { increment: 1 },
                totalSpent: { increment: appointment.totalPrice },
            },
        });

        res.json({
            ...appointment,
            message: 'Payment recorded successfully',
        });
    }),

    /**
     * GET /api/v1/beauty/slots
     * Get available time slots for a date
     */
    getAvailableSlots: asyncHandler(async (req, res) => {
        const { date, duration = 60 } = req.query;
        const tenantId = req.tenantId;

        const dayStart = new Date(date);
        dayStart.setHours(9, 0, 0, 0);

        const dayEnd = new Date(date);
        dayEnd.setHours(20, 0, 0, 0);

        // Get existing appointments
        const existing = await prisma.beautyAppointment.findMany({
            where: {
                tenantId,
                scheduledAt: { gte: dayStart, lt: dayEnd },
                status: { notIn: ['cancelled'] },
            },
            orderBy: { scheduledAt: 'asc' },
        });

        // Calculate available slots
        const slots = [];
        let currentTime = new Date(dayStart);
        const durationMs = parseInt(duration) * 60 * 1000;

        for (const apt of existing) {
            const aptStart = new Date(apt.scheduledAt);

            // Add slots before this appointment
            while (currentTime.getTime() + durationMs <= aptStart.getTime()) {
                slots.push({
                    start: new Date(currentTime),
                    end: new Date(currentTime.getTime() + durationMs),
                });
                currentTime = new Date(currentTime.getTime() + 30 * 60 * 1000); // 30min intervals
            }

            // Move past this appointment
            currentTime = new Date(aptStart.getTime() + apt.totalDuration * 60 * 1000);
        }

        // Add remaining slots
        while (currentTime.getTime() + durationMs <= dayEnd.getTime()) {
            slots.push({
                start: new Date(currentTime),
                end: new Date(currentTime.getTime() + durationMs),
            });
            currentTime = new Date(currentTime.getTime() + 30 * 60 * 1000);
        }

        res.json({ date, duration: parseInt(duration), slots });
    }),
};

/**
 * Format duration helper
 */
function formatDuration(minutes) {
    if (minutes < 60) return `${minutes}min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h${mins}min` : `${hours}h`;
}

export default {
    beautyClientController,
    beautyServiceController,
    beautyAppointmentController,
};
