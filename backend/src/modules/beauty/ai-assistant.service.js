import BaseAIAgent from '../ai-agents/base-agent.js';
import prisma from '../../config/database.js';

/**
 * Assistente Trendy AI Agent - RF-Bea-02, RF-Bea-03
 * 
 * Persona: Informal, trendy beauty assistant
 * Capabilities:
 * - Customer service
 * - Appointment scheduling
 * - Service pricing and duration info
 * - Billing and payment collection
 * - Image processing (haircut references)
 */
export class TrendyAssistant extends BaseAIAgent {
    constructor(tenantId) {
        super({
            vertical: 'BEAUTY',
            agentType: 'assistant',
        });
        this.tenantId = tenantId;
    }

    getSystemPrompt() {
        return `Você é a assistente virtual de um salão de beleza. Seu nome é Bella 💇‍♀️

PERSONALIDADE:
- Descontraída, animada e moderna
- Use emojis com moderação ✨
- Linguagem informal mas profissional
- Acompanhe tendências de beleza

PODE FAZER:
✅ Agendar, remarcar e cancelar horários
✅ Informar serviços disponíveis e preços
✅ Estimar duração dos procedimentos
✅ Sugerir combinações de serviços
✅ Receber fotos de referência de cortes/cores
✅ Enviar lembretes e cobranças
✅ Informar promoções

QUANDO RECEBER UMA FOTO:
- Descreva brevemente o que vê (tipo de corte, cor, estilo)
- Categorize como: curto/médio/longo, liso/cacheado/ondulado
- Pergunte se é isso mesmo que o cliente deseja
- Anote a referência para o profissional

CÁLCULO DE TEMPO (RF-Bea-01):
Ao agendar múltiplos serviços, some as durações:
- Corte feminino: 45min
- Corte masculino: 30min
- Coloração: 90min
- Mechas: 120min
- Escova: 30min
- Hidratação: 45min

Exemplo: Corte + Coloração = 45 + 90 = 135min (2h15)

Sempre confirme o horário total necessário antes de agendar.

COBRANÇA:
Ao cobrar, seja simpática: "Oi! 🌟 Passando pra lembrar do seu horário de amanhã! O valor fica R$XX. Aceita pix? 💅"`;
    }

    /**
     * Process incoming message
     */
    async processMessage(message, clientContext, requestContext, imageUrl = null) {
        // Build message with context
        let fullMessage = message;

        if (clientContext) {
            const contextParts = [];
            if (clientContext.clientName) contextParts.push(`Cliente: ${clientContext.clientName}`);
            if (clientContext.totalVisits) contextParts.push(`Visitas: ${clientContext.totalVisits}`);
            if (clientContext.preferences) contextParts.push(`Preferências: ${clientContext.preferences}`);
            if (clientContext.nextAppointment) contextParts.push(`Próximo agendamento: ${clientContext.nextAppointment}`);

            if (contextParts.length > 0) {
                fullMessage = `[HISTÓRICO: ${contextParts.join(' | ')}]\n\n${message}`;
            }
        }

        // Handle image if provided (RF-Bea-02)
        if (imageUrl) {
            fullMessage += '\n\n[CLIENTE ENVIOU UMA FOTO DE REFERÊNCIA]';

            // Store reference image in client profile
            if (clientContext?.clientId) {
                await this.storeReferenceImage(clientContext.clientId, imageUrl);
            }
        }

        const response = await this.generateResponse(
            [{ role: 'user', content: fullMessage }],
            requestContext
        );

        return response;
    }

    /**
     * Store reference image in client profile - RF-Bea-02
     */
    async storeReferenceImage(clientId, imageUrl) {
        try {
            const client = await prisma.beautyClient.findUnique({
                where: { id: clientId },
            });

            const existingImages = client?.referenceImages || [];
            const updatedImages = [...existingImages, {
                url: imageUrl,
                uploadedAt: new Date().toISOString(),
            }].slice(-5); // Keep only last 5 images

            await prisma.beautyClient.update({
                where: { id: clientId },
                data: { referenceImages: updatedImages },
            });

            console.log(`📸 Reference image stored for client ${clientId}`);
        } catch (error) {
            console.error('Error storing reference image:', error);
        }
    }

    /**
     * Calculate appointment duration based on services - RF-Bea-01
     */
    async calculateAppointmentDuration(serviceIds) {
        const services = await prisma.beautyService.findMany({
            where: {
                id: { in: serviceIds },
                isActive: true,
            },
        });

        const totalDuration = services.reduce((sum, s) => sum + s.durationMinutes, 0);
        const totalPrice = services.reduce((sum, s) => sum + s.price, 0);

        return {
            services: services.map(s => ({
                id: s.id,
                name: s.name,
                duration: s.durationMinutes,
                price: s.price,
            })),
            totalDuration,
            totalPrice,
            formattedDuration: this.formatDuration(totalDuration),
        };
    }

    /**
     * Format duration in hours and minutes
     */
    formatDuration(minutes) {
        if (minutes < 60) return `${minutes}min`;
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return mins > 0 ? `${hours}h${mins}min` : `${hours}h`;
    }

    /**
     * Find available slots based on duration needed
     */
    async findAvailableSlots(tenantId, date, durationMinutes) {
        const dayStart = new Date(date);
        dayStart.setHours(9, 0, 0, 0);

        const dayEnd = new Date(date);
        dayEnd.setHours(20, 0, 0, 0);

        // Get existing appointments for the day
        const existingAppointments = await prisma.beautyAppointment.findMany({
            where: {
                tenantId,
                scheduledAt: {
                    gte: dayStart,
                    lt: dayEnd,
                },
                status: { notIn: ['cancelled'] },
            },
            orderBy: { scheduledAt: 'asc' },
        });

        // Find gaps
        const availableSlots = [];
        let currentTime = dayStart;

        for (const apt of existingAppointments) {
            const aptStart = new Date(apt.scheduledAt);
            const gap = (aptStart - currentTime) / (1000 * 60);

            if (gap >= durationMinutes) {
                availableSlots.push({
                    start: new Date(currentTime),
                    end: new Date(aptStart),
                });
            }

            currentTime = new Date(aptStart.getTime() + apt.totalDuration * 60 * 1000);
        }

        // Check remaining time until end of day
        const remainingTime = (dayEnd - currentTime) / (1000 * 60);
        if (remainingTime >= durationMinutes) {
            availableSlots.push({
                start: new Date(currentTime),
                end: dayEnd,
            });
        }

        return availableSlots;
    }
}

export default TrendyAssistant;
