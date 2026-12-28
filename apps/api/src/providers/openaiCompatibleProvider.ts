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
      } catch (error) {
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        throw new ProviderRequestError(
          isTimeout
            ? 'AI provider request timed out. Please try again.'
            : 'Could not reach the configured AI provider. Check AI_BASE_URL and your network connection.',
          isTimeout ? 504 : 502,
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

      const extracted = extractOpenAIReply(payload)
      if (!extracted.ok) {
        throw new ProviderRequestError(extracted.message, 502)
      }

      return {
        reply: extracted.reply,
        provider: 'openai-compatible',
        model: options.model,
      }
    },
  }
}

function extractOpenAIReply(
  payload: unknown,
): { ok: true; reply: string } | { ok: false; message: string } {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, message: 'AI provider returned an empty response.' }
  }
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || choices.length === 0) {
    return { ok: false, message: 'AI provider returned an empty response.' }
  }
  const firstChoice = choices[0] as {
    finish_reason?: unknown
    message?: unknown
  }
  if (firstChoice.finish_reason === 'content_filter') {
    return {
      ok: false,
      message:
        'The AI provider declined to share a response for safety reasons. Please rephrase your question calmly.',
    }
  }
  const message = firstChoice.message
  if (typeof message !== 'object' || message === null) {
    return { ok: false, message: 'AI provider returned an empty response.' }
  }
  const content = (message as { content?: unknown }).content
  if (typeof content !== 'string') {
    return { ok: false, message: 'AI provider returned an empty response.' }
  }
  const trimmed = content.trim()
  return trimmed.length > 0
    ? { ok: true, reply: trimmed }
    : { ok: false, message: 'AI provider returned an empty response.' }
}
