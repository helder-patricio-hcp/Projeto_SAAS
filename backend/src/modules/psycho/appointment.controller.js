import { z } from 'zod';
import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';

/**
 * Validation Schemas
 */
const createAppointmentSchema = z.object({
    patientId: z.string().uuid(),
    scheduledAt: z.string().datetime(),
    durationMinutes: z.number().min(15).max(120).default(50),
    sessionType: z.enum(['individual', 'couple', 'family']).default('individual'),
    price: z.number().min(0).optional(),
    notes: z.string().optional(),
});

/**
 * PsychoManager Appointment Controller - RF-Psy-03
 */
export const psychoAppointmentController = {
    /**
     * POST /api/v1/psycho/appointments
     * Schedule a new session
     */
    create: asyncHandler(async (req, res) => {
        const data = createAppointmentSchema.parse(req.body);
        const tenantId = req.tenantId;

        // Verify patient exists
        const patient = await prisma.patient.findFirst({
            where: { id: data.patientId, tenantId },
        });

        if (!patient) {
            throw ApiError.notFound('Patient not found');
        }

        // Check for time conflicts
        const scheduledAt = new Date(data.scheduledAt);
        const endTime = new Date(scheduledAt.getTime() + data.durationMinutes * 60 * 1000);

        const conflicting = await prisma.psychoAppointment.findFirst({
            where: {
                tenantId,
                status: { notIn: ['cancelled', 'no_show'] },
                OR: [
                    {
                        scheduledAt: { gte: scheduledAt, lt: endTime },
                    },
                    {
                        AND: [
                            { scheduledAt: { lte: scheduledAt } },
                            // Check if existing appointment extends into this slot
                        ],
                    },
                ],
            },
        });

        if (conflicting) {
            throw ApiError.conflict('Time slot is not available', 'SLOT_UNAVAILABLE');
        }

        const appointment = await prisma.psychoAppointment.create({
            data: {
                tenantId,
                patientId: data.patientId,
                scheduledAt,
                durationMinutes: data.durationMinutes,
                sessionType: data.sessionType,
                price: data.price,
                notes: data.notes,
            },
            include: {
                patient: { select: { id: true, fullName: true, phone: true } },
            },
        });

        res.status(201).json(appointment);
    }),

    /**
     * GET /api/v1/psycho/appointments
     * List appointments with date range
     */
    list: asyncHandler(async (req, res) => {
        const { startDate, endDate, status, patientId, page = 1, limit = 50 } = req.query;
        const tenantId = req.tenantId;

        const where = { tenantId };

        if (startDate && endDate) {
            where.scheduledAt = {
                gte: new Date(startDate),
                lte: new Date(endDate),
            };
        }

        if (status) where.status = status;
        if (patientId) where.patientId = patientId;

        const appointments = await prisma.psychoAppointment.findMany({
            where,
            skip: (parseInt(page) - 1) * parseInt(limit),
            take: parseInt(limit),
            orderBy: { scheduledAt: 'asc' },
            include: {
                patient: { select: { id: true, fullName: true, phone: true } },
            },
        });

        res.json({ appointments });
    }),

    /**
     * GET /api/v1/psycho/appointments/today
     * Get today's schedule
     */
    getToday: asyncHandler(async (req, res) => {
        const tenantId = req.tenantId;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const appointments = await prisma.psychoAppointment.findMany({
            where: {
                tenantId,
                scheduledAt: { gte: today, lt: tomorrow },
            },
            orderBy: { scheduledAt: 'asc' },
            include: {
                patient: { select: { id: true, fullName: true, phone: true } },
            },
        });

        res.json({
            date: today.toISOString().split('T')[0],
            count: appointments.length,
            appointments,
        });
    }),

    /**
     * PATCH /api/v1/psycho/appointments/:id
     * Update appointment status
     */
    update: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { status, notes, price } = req.body;
        const tenantId = req.tenantId;

        const appointment = await prisma.psychoAppointment.findFirst({
            where: { id, tenantId },
        });

        if (!appointment) {
            throw ApiError.notFound('Appointment not found');
        }

        const updated = await prisma.psychoAppointment.update({
            where: { id },
            data: {
                ...(status && { status }),
                ...(notes !== undefined && { notes }),
                ...(price !== undefined && { price }),
            },
            include: {
                patient: { select: { id: true, fullName: true } },
            },
        });

        res.json(updated);
    }),

    /**
     * POST /api/v1/psycho/appointments/:id/complete
     * Mark session as completed and optionally record payment
     */
    complete: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { isPaid, paidAt } = req.body;
        const tenantId = req.tenantId;

        const appointment = await prisma.psychoAppointment.update({
            where: { id },
            data: {
                status: 'completed',
                ...(isPaid && { isPaid: true, paidAt: paidAt ? new Date(paidAt) : new Date() }),
            },
        });

        res.json({
            ...appointment,
            message: 'Session marked as completed',
        });
    }),

    /**
     * POST /api/v1/psycho/appointments/:id/cancel
     * Cancel an appointment
     */
    cancel: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { reason } = req.body;
        const tenantId = req.tenantId;

        const appointment = await prisma.psychoAppointment.update({
            where: { id },
            data: {
                status: 'cancelled',
                notes: reason ? `Cancelado: ${reason}` : 'Cancelado',
            },
        });

        res.json({
            ...appointment,
            message: 'Appointment cancelled',
        });
    }),

    /**
     * POST /api/v1/psycho/appointments/:id/payment
     * Record payment for a session - RF-Psy-03 (Administrativo e Financeiro)
     */
    recordPayment: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { amount } = req.body;
        const tenantId = req.tenantId;

        const appointment = await prisma.psychoAppointment.update({
            where: { id },
            data: {
                isPaid: true,
                paidAt: new Date(),
                price: amount || undefined,
            },
        });

        res.json({
            ...appointment,
            message: 'Payment recorded successfully',
        });
    }),

    /**
     * GET /api/v1/psycho/appointments/pending-payments
     * List sessions with pending payments
     */
    getPendingPayments: asyncHandler(async (req, res) => {
        const tenantId = req.tenantId;

        const appointments = await prisma.psychoAppointment.findMany({
            where: {
                tenantId,
                status: 'completed',
                isPaid: false,
            },
            orderBy: { scheduledAt: 'desc' },
            include: {
                patient: { select: { id: true, fullName: true, phone: true, email: true } },
            },
        });

        const totalPending = appointments.reduce((sum, a) => sum + (a.price || 0), 0);

        res.json({
            count: appointments.length,
            totalPending,
            appointments,
        });
    }),
};

export default psychoAppointmentController;
