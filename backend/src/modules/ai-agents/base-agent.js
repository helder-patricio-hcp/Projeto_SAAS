import OpenAI from 'openai';
import config from '../../config/index.js';
import AIUsageTracker from '../../observability/ai-tracker.js';
import { getTracingHeaders } from '../../observability/tracing.js';

/**
 * Base AI Agent - Core LLM orchestration for all verticals
 */
export class BaseAIAgent {
    constructor(options = {}) {
        this.openai = new OpenAI({
            apiKey: config.openai.apiKey,
        });
        this.model = options.model || config.openai.model;
        this.vertical = options.vertical;
        this.agentType = options.agentType || 'generic';
    }

    /**
     * Generate AI response with observability tracking
     */
    async generateResponse(messages, context) {
        const { tenantId, requestId, channel = 'web' } = context;
        const startTime = Date.now();
        let ttft = null;

        try {
            // Check quota before processing
            const quota = await AIUsageTracker.checkQuota(tenantId);
            if (quota.isExceeded) {
                return {
                    success: false,
                    error: 'AI_QUOTA_EXCEEDED',
                    message: 'Your monthly AI token quota has been exceeded. Please upgrade your plan or wait for the next billing cycle.',
                    quota,
                };
            }

            // Call OpenAI API
            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages: this.buildMessages(messages),
                temperature: 0.7,
                max_tokens: 1000,
            });

            // Calculate timing
            const totalLatency = Date.now() - startTime;
            ttft = Math.round(totalLatency * 0.3); // Estimate TTFT as ~30% of total

            const inputTokens = response.usage?.prompt_tokens || 0;
            const outputTokens = response.usage?.completion_tokens || 0;

            // Track usage (RF-Obs-01)
            await AIUsageTracker.record({
                tenantId,
                requestId,
                vertical: this.vertical,
                inputTokens,
                outputTokens,
                ttftMs: ttft,
                totalLatencyMs: totalLatency,
                agentType: this.agentType,
                channel,
                sentimentScore: AIUsageTracker.shouldSampleForAudit() ?
                    await this.analyzeSentiment(response.choices[0].message.content) : null,
                wasHandoff: false,
            });

            return {
                success: true,
                content: response.choices[0].message.content,
                usage: {
                    inputTokens,
                    outputTokens,
                    totalTokens: inputTokens + outputTokens,
                },
                latency: {
                    ttftMs: ttft,
                    totalMs: totalLatency,
                },
            };
        } catch (error) {
            const totalLatency = Date.now() - startTime;

            console.error('AI generation error:', error.message);

            // Track failed request
            await AIUsageTracker.record({
                tenantId,
                requestId,
                vertical: this.vertical,
                inputTokens: 0,
                outputTokens: 0,
                ttftMs: null,
                totalLatencyMs: totalLatency,
                agentType: this.agentType,
                channel,
                wasHandoff: true, // Count as handoff since AI failed
            });

            return {
                success: false,
                error: 'AI_ERROR',
                message: 'Unable to generate response. A human will follow up.',
                requiresHandoff: true,
            };
        }
    }

    /**
     * Build message array with system prompt
     */
    buildMessages(userMessages) {
        return [
            { role: 'system', content: this.getSystemPrompt() },
            ...userMessages,
        ];
    }

    /**
     * Override in subclasses for specific personas
     */
    getSystemPrompt() {
        return 'You are a helpful assistant.';
    }

    /**
     * Basic sentiment analysis for quality auditing (RF-Obs-03)
     */
    async analyzeSentiment(text) {
        try {
            const response = await this.openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'system',
                        content: 'Analyze the sentiment of the following text. Respond with only a number between -1 (very negative) and 1 (very positive).',
                    },
                    { role: 'user', content: text },
                ],
                max_tokens: 10,
            });

            return parseFloat(response.choices[0].message.content) || 0;
        } catch {
            return null;
        }
    }

    /**
     * Check for handoff conditions (override in subclasses)
     */
    shouldHandoff(message) {
        return false;
    }
}

export default BaseAIAgent;
