import {
  ProviderRequestError,
  type CompanionAIProvider,
  type ProviderGenerateInput,
  type ProviderGenerateOutput,
} from './types.js'

type OpenAICompatibleOptions = {
  apiKey: string
  model: string
  baseUrl: string
  timeoutMs: number
}

/**
 * Provider-independent adapter for any OpenAI-compatible Chat Completions API
 * (OpenAI, Groq, OpenRouter, Together, local Ollama/vLLM, etc.).
 */
export function createOpenAICompatibleProvider(
  options: OpenAICompatibleOptions,
): CompanionAIProvider {
  const endpoint = `${options.baseUrl}/chat/completions`

  return {
    id: 'openai-compatible',
    model: options.model,
    isConfigured: true,
    statusMessage: `Connected using openai-compatible (${options.model}).`,
    async generateReply(
      input: ProviderGenerateInput,
    ): Promise<ProviderGenerateOutput> {
      const messages = [
        { role: 'system', content: input.systemPrompt },
        ...input.history.map((turn) => ({
          role: turn.role,
          content: turn.content,
        })),
        { role: 'user', content: input.message },
      ]

      let response: Response
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${options.apiKey}`,
          },
          body: JSON.stringify({
            model: options.model,
            messages,
            temperature: 0.5,
            max_tokens: 700,
          }),
          signal: AbortSignal.timeout(options.timeoutMs),
        })
      } catch {
        throw new ProviderRequestError(
          'Could not reach the configured AI provider before timing out. Please try again.',
          504,
        )
      }

      if (!response.ok) {
        throw new ProviderRequestError(
          `AI provider returned HTTP ${response.status}. Check your server AI_API_KEY, AI_MODEL, or AI_BASE_URL configuration.`,
          502,
        )
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new ProviderRequestError(
          'AI provider returned an unreadable response.',
          502,
        )
      }

      const content = extractOpenAIReply(payload)
      if (!content) {
        throw new ProviderRequestError(
          'AI provider returned an empty response.',
          502,
        )
      }

      return {
        reply: content,
        provider: 'openai-compatible',
        model: options.model,
      }
    },
  }
}

function extractOpenAIReply(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || choices.length === 0) return null
  const message = (choices[0] as { message?: unknown }).message
  if (typeof message !== 'object' || message === null) return null
  const content = (message as { content?: unknown }).content
  if (typeof content !== 'string') return null
  const trimmed = content.trim()
  return trimmed.length > 0 ? trimmed : null
}
