import { Router } from 'express';
import { authMiddleware, requireVertical, adminOnly } from '../../middleware/auth.js';
import { tenantController } from '../control-plane/tenant.controller.js';
import { featureFlagsController } from '../control-plane/feature-flags.service.js';
import { patientController, clinicalNoteController } from '../psycho/patient.controller.js';
import psychoAppointmentController from '../psycho/appointment.controller.js';
import {
    beautyClientController,
    beautyServiceController,
    beautyAppointmentController
} from '../beauty/beauty.controller.js';
import messagingController from '../messaging/messaging.controller.js';

const router = Router();

// ===========================================
// ADMIN / CONTROL PLANE ROUTES
// ===========================================

// Tenant Management (Admin)
router.post('/admin/v1/tenants/provision', adminOnly, tenantController.provision);
router.get('/admin/v1/tenants', adminOnly, tenantController.list);
router.get('/admin/v1/tenants/:id', adminOnly, tenantController.getById);
router.post('/admin/v1/tenants/:id/suspend', adminOnly, tenantController.suspend);
router.post('/admin/v1/tenants/:id/reactivate', adminOnly, tenantController.reactivate);

// Feature Flags (Admin)
router.get('/admin/v1/feature-flags', adminOnly, featureFlagsController.listAll);
router.post('/admin/v1/feature-flags', adminOnly, featureFlagsController.upsert);
router.post('/admin/v1/feature-flags/:key/overrides', adminOnly, featureFlagsController.setOverride);
router.delete('/admin/v1/feature-flags/:key/overrides/:tenantId', adminOnly, featureFlagsController.removeOverride);

// ===========================================
// PUBLIC API (Authenticated)
// ===========================================

// Feature Flags for current user
router.get('/api/v1/feature-flags', authMiddleware, featureFlagsController.getForCurrentUser);
router.get('/api/v1/feature-flags/:key', authMiddleware, featureFlagsController.checkFlag);

// ===========================================
// PSYCHOMANAGER ROUTES (Psychology Vertical)
// ===========================================

// Patients
router.post('/api/v1/psycho/patients',
    authMiddleware, requireVertical('PSYCHOLOGY'), patientController.create);
router.get('/api/v1/psycho/patients',
    authMiddleware, requireVertical('PSYCHOLOGY'), patientController.list);
router.get('/api/v1/psycho/patients/:id',
    authMiddleware, requireVertical('PSYCHOLOGY'), patientController.getById);
router.patch('/api/v1/psycho/patients/:id',
    authMiddleware, requireVertical('PSYCHOLOGY'), patientController.update);

// Clinical Notes
router.post('/api/v1/psycho/notes',
    authMiddleware, requireVertical('PSYCHOLOGY'), clinicalNoteController.create);
router.get('/api/v1/psycho/notes/:id',
    authMiddleware, requireVertical('PSYCHOLOGY'), clinicalNoteController.getById);
router.post('/api/v1/psycho/notes/:id/amend',
    authMiddleware, requireVertical('PSYCHOLOGY'), clinicalNoteController.amend);
router.get('/api/v1/psycho/patients/:patientId/notes',
    authMiddleware, requireVertical('PSYCHOLOGY'), clinicalNoteController.listByPatient);

// Appointments
router.post('/api/v1/psycho/appointments',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.create);
router.get('/api/v1/psycho/appointments',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.list);
router.get('/api/v1/psycho/appointments/today',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.getToday);
router.get('/api/v1/psycho/appointments/pending-payments',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.getPendingPayments);
router.patch('/api/v1/psycho/appointments/:id',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.update);
router.post('/api/v1/psycho/appointments/:id/complete',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.complete);
router.post('/api/v1/psycho/appointments/:id/cancel',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.cancel);
router.post('/api/v1/psycho/appointments/:id/payment',
    authMiddleware, requireVertical('PSYCHOLOGY'), psychoAppointmentController.recordPayment);

// ===========================================
// BEAUTYBOSS ROUTES (Beauty Vertical)
// ===========================================

// Clients
router.post('/api/v1/beauty/clients',
    authMiddleware, requireVertical('BEAUTY'), beautyClientController.create);
router.get('/api/v1/beauty/clients',
    authMiddleware, requireVertical('BEAUTY'), beautyClientController.list);
router.get('/api/v1/beauty/clients/:id',
    authMiddleware, requireVertical('BEAUTY'), beautyClientController.getById);
router.patch('/api/v1/beauty/clients/:id',
    authMiddleware, requireVertical('BEAUTY'), beautyClientController.update);

// Services
router.post('/api/v1/beauty/services',
    authMiddleware, requireVertical('BEAUTY'), beautyServiceController.create);
router.get('/api/v1/beauty/services',
    authMiddleware, requireVertical('BEAUTY'), beautyServiceController.list);
router.patch('/api/v1/beauty/services/:id',
    authMiddleware, requireVertical('BEAUTY'), beautyServiceController.update);

// Appointments
router.post('/api/v1/beauty/appointments',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.create);
router.get('/api/v1/beauty/appointments',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.list);
router.get('/api/v1/beauty/appointments/today',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.getToday);
router.get('/api/v1/beauty/slots',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.getAvailableSlots);
router.patch('/api/v1/beauty/appointments/:id/status',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.updateStatus);
router.post('/api/v1/beauty/appointments/:id/payment',
    authMiddleware, requireVertical('BEAUTY'), beautyAppointmentController.recordPayment);

// ===========================================
// MESSAGING / AI AGENT ROUTES
// ===========================================

// WhatsApp Webhook Simulator
router.post('/webhooks/whatsapp', messagingController.handleWhatsAppWebhook);
router.get('/webhooks/whatsapp', messagingController.verifyWhatsAppWebhook);

// Messaging API (for testing/simulation)
router.post('/api/v1/messaging/simulate', authMiddleware, messagingController.simulateMessage);
router.get('/api/v1/messaging/conversations', authMiddleware, messagingController.listConversations);
router.get('/api/v1/messaging/conversations/:id', authMiddleware, messagingController.getConversation);

export default router;
