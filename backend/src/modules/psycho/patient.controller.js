import { z } from 'zod';
import prisma from '../../config/database.js';
import { asyncHandler, ApiError } from '../../middleware/error-handler.js';

/**
 * Validation Schemas
 */
const createPatientSchema = z.object({
    fullName: z.string().min(2),
    phone: z.string().min(10),
    email: z.string().email().optional(),
    dateOfBirth: z.string().datetime().optional(),
    initialComplaint: z.string().optional(),
});

const createNoteSchema = z.object({
    patientId: z.string().uuid(),
    content: z.string().min(1),
    noteType: z.enum(['session', 'evolution', 'observation']),
    sessionDate: z.string().datetime(),
});

const amendNoteSchema = z.object({
    previousNoteId: z.string().uuid(),
    content: z.string().min(1),
    reason: z.string().min(1), // Why amending
});

/**
 * Patient Controller - PsychoManager Vertical
 */
export const patientController = {
    /**
     * POST /api/v1/psycho/patients
     * Create new patient
     */
    create: asyncHandler(async (req, res) => {
        const data = createPatientSchema.parse(req.body);
        const tenantId = req.tenantId;

        const patient = await prisma.patient.create({
            data: {
                tenantId,
                fullName: data.fullName,
                phone: data.phone,
                email: data.email,
                dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
                initialComplaint: data.initialComplaint,
            },
        });

        // Audit log
        await createAuditLog(req, 'CREATE', 'patient', patient.id, null, patient);

        res.status(201).json(patient);
    }),

    /**
     * GET /api/v1/psycho/patients
     * List patients with search
     */
    list: asyncHandler(async (req, res) => {
        const { search, page = 1, limit = 20, active } = req.query;
        const tenantId = req.tenantId;

        const where = { tenantId };

        if (search) {
            where.OR = [
                { fullName: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }

        if (active !== undefined) {
            where.isActive = active === 'true';
        }

        const [patients, total] = await Promise.all([
            prisma.patient.findMany({
                where,
                skip: (parseInt(page) - 1) * parseInt(limit),
                take: parseInt(limit),
                orderBy: { fullName: 'asc' },
                select: {
                    id: true,
                    fullName: true,
                    phone: true,
                    email: true,
                    isActive: true,
                    createdAt: true,
                    _count: { select: { appointments: true } },
                },
            }),
            prisma.patient.count({ where }),
        ]);

        // Audit log for data access (view)
        await createAuditLog(req, 'VIEW', 'patient_list', 'batch', null, { count: patients.length });

        res.json({
            data: patients,
            pagination: { page: parseInt(page), limit: parseInt(limit), total },
        });
    }),

    /**
     * GET /api/v1/psycho/patients/:id
     * Get patient details
     */
    getById: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;

        const patient = await prisma.patient.findFirst({
            where: { id, tenantId },
            include: {
                appointments: {
                    orderBy: { scheduledAt: 'desc' },
                    take: 10,
                },
                clinicalNotes: {
                    orderBy: { sessionDate: 'desc' },
                    take: 5,
                    select: {
                        id: true,
                        noteType: true,
                        sessionDate: true,
                        createdAt: true,
                        isAmendment: true,
                        // Content NOT included for list view
                    },
                },
            },
        });

        if (!patient) {
            throw ApiError.notFound('Patient not found');
        }

        // Audit log
        await createAuditLog(req, 'VIEW', 'patient', id);

        res.json(patient);
    }),

    /**
     * PATCH /api/v1/psycho/patients/:id
     * Update patient (non-clinical data only)
     */
    update: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;

        const patient = await prisma.patient.findFirst({
            where: { id, tenantId },
        });

        if (!patient) {
            throw ApiError.notFound('Patient not found');
        }

        const { fullName, phone, email, isActive } = req.body;

        const updated = await prisma.patient.update({
            where: { id },
            data: {
                ...(fullName && { fullName }),
                ...(phone && { phone }),
                ...(email !== undefined && { email }),
                ...(isActive !== undefined && { isActive }),
            },
        });

        // Audit log with before/after
        await createAuditLog(req, 'UPDATE', 'patient', id, patient, updated);

        res.json(updated);
    }),
};

/**
 * Clinical Notes Controller - RF-Psy-01: Prontuário Imutável
 */
export const clinicalNoteController = {
    /**
     * POST /api/v1/psycho/notes
     * Create clinical note (IMMUTABLE after creation)
     */
    create: asyncHandler(async (req, res) => {
        const data = createNoteSchema.parse(req.body);
        const tenantId = req.tenantId;
        const userId = req.user.id;

        // Verify patient belongs to tenant
        const patient = await prisma.patient.findFirst({
            where: { id: data.patientId, tenantId },
        });

        if (!patient) {
            throw ApiError.notFound('Patient not found');
        }

        const note = await prisma.clinicalNote.create({
            data: {
                patientId: data.patientId,
                tenantId,
                content: data.content,
                noteType: data.noteType,
                sessionDate: new Date(data.sessionDate),
                createdBy: userId,
            },
        });

        // Comprehensive audit log (20 year retention - RNF-04)
        await createAuditLog(req, 'CREATE', 'clinical_note', note.id, null, {
            noteId: note.id,
            patientId: data.patientId,
            noteType: data.noteType,
            sessionDate: data.sessionDate,
            contentLength: data.content.length,
            // Content hash for integrity verification (not actual content)
            contentHash: hashContent(data.content),
        });

        res.status(201).json({
            id: note.id,
            patientId: note.patientId,
            noteType: note.noteType,
            sessionDate: note.sessionDate,
            version: note.version,
            createdAt: note.createdAt,
            message: 'Clinical note created. This record is immutable.',
        });
    }),

    /**
     * POST /api/v1/psycho/notes/:id/amend
     * Amend a clinical note (creates new version, original preserved) - RF-Psy-01
     */
    amend: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const data = amendNoteSchema.parse({ previousNoteId: id, ...req.body });
        const tenantId = req.tenantId;
        const userId = req.user.id;

        // Get original note
        const originalNote = await prisma.clinicalNote.findFirst({
            where: { id, tenantId },
        });

        if (!originalNote) {
            throw ApiError.notFound('Original note not found');
        }

        // Create amendment (new note linked to original)
        const amendment = await prisma.clinicalNote.create({
            data: {
                patientId: originalNote.patientId,
                tenantId,
                content: data.content,
                noteType: originalNote.noteType,
                sessionDate: originalNote.sessionDate,
                version: originalNote.version + 1,
                previousNoteId: originalNote.id,
                isAmendment: true,
                createdBy: userId,
            },
        });

        // Audit log
        await createAuditLog(req, 'AMEND', 'clinical_note', amendment.id,
            { originalNoteId: id, reason: data.reason },
            { amendmentId: amendment.id, version: amendment.version }
        );

        res.status(201).json({
            id: amendment.id,
            previousNoteId: originalNote.id,
            version: amendment.version,
            isAmendment: true,
            message: 'Amendment created. Original record preserved.',
        });
    }),

    /**
     * GET /api/v1/psycho/notes/:id
     * View clinical note content
     */
    getById: asyncHandler(async (req, res) => {
        const { id } = req.params;
        const tenantId = req.tenantId;

        const note = await prisma.clinicalNote.findFirst({
            where: { id, tenantId },
            include: {
                patient: {
                    select: { id: true, fullName: true },
                },
            },
        });

        if (!note) {
            throw ApiError.notFound('Clinical note not found');
        }

        // Get amendment history if exists
        let amendments = [];
        if (!note.isAmendment) {
            amendments = await prisma.clinicalNote.findMany({
                where: { previousNoteId: id },
                orderBy: { version: 'asc' },
                select: {
                    id: true,
                    version: true,
                    createdAt: true,
                },
            });
        }

        // Audit log (CRITICAL - all clinical note access is logged)
        await createAuditLog(req, 'VIEW', 'clinical_note', id);

        res.json({
            ...note,
            amendments,
        });
    }),

    /**
     * GET /api/v1/psycho/patients/:patientId/notes
     * List all notes for a patient
     */
    listByPatient: asyncHandler(async (req, res) => {
        const { patientId } = req.params;
        const tenantId = req.tenantId;

        const notes = await prisma.clinicalNote.findMany({
            where: { patientId, tenantId },
            orderBy: [
                { sessionDate: 'desc' },
                { version: 'desc' },
            ],
            select: {
                id: true,
                noteType: true,
                sessionDate: true,
                version: true,
                isAmendment: true,
                previousNoteId: true,
                createdAt: true,
            },
        });

        // Audit log
        await createAuditLog(req, 'VIEW', 'clinical_notes_list', patientId);

        res.json({ notes });
    }),
};

/**
 * Create audit log entry
 */
async function createAuditLog(req, action, resourceType, resourceId, previousValue = null, newValue = null) {
    try {
        await prisma.auditLog.create({
            data: {
                tenantId: req.tenantId,
                userId: req.user?.id,
                requestId: req.requestId,
                action,
                resourceType,
                resourceId,
                previousValue,
                newValue,
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'],
            },
        });
    } catch (error) {
        req.logger?.error('Failed to create audit log', { error: error.message });
    }
}

/**
 * Simple content hash for integrity verification
 */
function hashContent(content) {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
        const char = content.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return hash.toString(16);
}

export default { patientController, clinicalNoteController };
