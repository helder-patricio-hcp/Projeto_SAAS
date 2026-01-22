import BaseAIAgent from './base-agent.js';
import prisma from '../../config/database.js';

/**
 * Risk Keywords for Mental Health Safety - RF-Psy-02
 */
const RISK_KEYWORDS = [
    // Portuguese
    'suicídio', 'suicidio', 'me matar', 'matar-me', 'acabar com tudo',
    'não aguento mais', 'nao aguento mais', 'quero morrer', 'desejo morrer',
    'automutilação', 'automutilacao', 'me cortar', 'fazer mal a mim',
    'overdose', 'veneno',
    // English (for bilingual support)
    'suicide', 'kill myself', 'end it all', 'self-harm', 'cut myself',
];

/**
 * Secretária Clínica AI Agent - RF-Psy-02, RF-Psy-03
 * 
 * Persona: Empathetic clinical secretary
 * Capabilities:
 * - Customer service
 * - Session scheduling
 * - Billing and payment collection
 * 
 * STRICTLY PROHIBITED:
 * - Providing diagnoses
 * - Clinical advice
 * - Therapeutic interventions
 */
export class SecretaryAgent extends BaseAIAgent {
    constructor(tenantId) {
        super({
            vertical: 'PSYCHOLOGY',
            agentType: 'secretary',
        });
        this.tenantId = tenantId;
    }

    getSystemPrompt() {
        return `Você é a Secretária Virtual de um consultório de psicologia. Seu nome é Clara.

PERSONALIDADE:
- Empática, acolhedora e profissional
- Linguagem clara e respeitosa
- Tom calmo e reconfortante

PODE FAZER:
✅ Agendar, remarcar e cancelar consultas
✅ Informar sobre horários disponíveis
✅ Informar valores das sessões
✅ Enviar lembretes de pagamento
✅ Tirar dúvidas sobre funcionamento do consultório
✅ Confirmar presenças

ESTRITAMENTE PROIBIDO:
❌ Fornecer diagnósticos de qualquer tipo
❌ Dar conselhos terapêuticos ou clínicos
❌ Interpretar sintomas ou comportamentos
❌ Sugerir medicamentos
❌ Fazer qualquer tipo de intervenção psicológica

Se o paciente tentar discutir questões clínicas, responda:
"Essas questões são muito importantes e devem ser conversadas diretamente com o(a) psicólogo(a) durante a sua sessão. Posso ajudá-lo(a) a agendar um horário?"

IMPORTANTE - DETECÇÃO DE RISCO:
Se o paciente mencionar pensamentos de automutilação, suicídio, ou desejo de fazer mal a si mesmo:
1. Responda com empatia e acolhimento
2. SEMPRE inclua no final da mensagem: [ALERTA_RISCO]
3. Oriente a ligar para o CVV: 188 (24 horas)

Sempre termine suas mensagens perguntando se pode ajudar com algo mais.`;
    }

    /**
     * Process incoming message with risk detection
     */
    async processMessage(message, patientContext, requestContext) {
        // Check for risk keywords - RF-Psy-02
        const hasRiskIndicator = this.detectRisk(message);

        const response = await this.generateResponse(
            [
                {
                    role: 'user',
                    content: this.buildContextualMessage(message, patientContext),
                },
            ],
            requestContext
        );

        // Add risk alert if detected (will be caught by response or by keyword scan)
        if (hasRiskIndicator || (response.success && response.content.includes('[ALERTA_RISCO]'))) {
            response.riskAlert = true;
            response.alertType = 'SELF_HARM_RISK';

            // Remove internal marker from response
            if (response.content) {
                response.content = response.content.replace('[ALERTA_RISCO]', '').trim();
            }

            // TODO: Send push notification to professional
            await this.sendRiskAlert(patientContext, message, requestContext.tenantId);
        }

        return response;
    }

    /**
     * Detect risk keywords in message
     */
    detectRisk(message) {
        const lowerMessage = message.toLowerCase();
        return RISK_KEYWORDS.some(keyword => lowerMessage.includes(keyword));
    }

    /**
     * Send immediate alert to professional - RF-Psy-02
     */
    async sendRiskAlert(patientContext, originalMessage, tenantId) {
        console.warn('🚨 RISK ALERT TRIGGERED', {
            tenantId,
            patientId: patientContext?.patientId,
            timestamp: new Date().toISOString(),
        });

        // TODO: Implement actual notification system
        // - Push notification to mobile app
        // - SMS to professional
        // - Email notification
        // - Internal dashboard alert

        // Log audit entry
        if (patientContext?.patientId) {
            await prisma.auditLog.create({
                data: {
                    tenantId,
                    requestId: 'RISK_ALERT_' + Date.now(),
                    action: 'RISK_ALERT',
                    resourceType: 'patient',
                    resourceId: patientContext.patientId,
                    newValue: {
                        alertType: 'SELF_HARM_RISK',
                        timestamp: new Date().toISOString(),
                        // Message content is NOT stored for privacy
                        triggered: true,
                    },
                },
            });
        }
    }

    /**
     * Build context-aware message for AI
     */
    buildContextualMessage(message, patientContext) {
        if (!patientContext) {
            return message;
        }

        const contextInfo = [];
        if (patientContext.patientName) {
            contextInfo.push(`Paciente: ${patientContext.patientName}`);
        }
        if (patientContext.lastAppointment) {
            contextInfo.push(`Última consulta: ${patientContext.lastAppointment}`);
        }
        if (patientContext.nextAppointment) {
            contextInfo.push(`Próxima consulta: ${patientContext.nextAppointment}`);
        }
        if (patientContext.pendingPayment) {
            contextInfo.push(`Pagamento pendente: R$ ${patientContext.pendingPayment}`);
        }

        if (contextInfo.length > 0) {
            return `[CONTEXTO: ${contextInfo.join(' | ')}]\n\nMensagem do paciente: ${message}`;
        }

        return message;
    }

    /**
     * Check if message requires human handoff
     */
    shouldHandoff(message) {
        const handoffKeywords = [
            'falar com humano', 'falar com pessoa',
            'atendente real', 'não quero robô',
            'falar com o psicólogo', 'falar com a psicóloga',
        ];

        const lowerMessage = message.toLowerCase();
        return handoffKeywords.some(kw => lowerMessage.includes(kw));
    }
}

export default SecretaryAgent;
