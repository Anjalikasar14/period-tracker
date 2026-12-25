import {
  ProviderRequestError,
  type CompanionAIProvider,
  type ProviderGenerateInput,
  type ProviderGenerateOutput,
} from './types.js'

type GeminiProviderOptions = {
  apiKey: string
  model: string
  timeoutMs: number
}

/**
 * Direct REST adapter for Google Gemini `generateContent` API.
 * Uses the `x-goog-api-key` header (never logs keys or embeds them in URLs).
 */
export function createGeminiProvider(
  options: GeminiProviderOptions,
): CompanionAIProvider {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(options.model)}:generateContent`

  return {
    id: 'gemini',
    model: options.model,
    isConfigured: true,
    statusMessage: `Connected using gemini (${options.model}).`,
    async generateReply(
      input: ProviderGenerateInput,
    ): Promise<ProviderGenerateOutput> {
      const contents = [
        ...input.history.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.content }],
        })),
        { role: 'user', parts: [{ text: input.message }] },
      ]

      let response: Response
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': options.apiKey,
          },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: input.systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.5,
              maxOutputTokens: 700,
            },
          }),
          signal: AbortSignal.timeout(options.timeoutMs),
        })
      } catch {
        throw new ProviderRequestError(
          'Could not reach the configured Gemini API before timing out. Please try again.',
          504,
        )
      }

      if (!response.ok) {
        throw new ProviderRequestError(
          `Gemini API returned HTTP ${response.status}. Check your server AI_API_KEY and AI_MODEL configuration.`,
          502,
        )
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new ProviderRequestError(
          'Gemini API returned an unreadable response.',
          502,
        )
      }

      const content = extractGeminiReply(payload)
      if (!content) {
        throw new ProviderRequestError(
          'Gemini API returned an empty response.',
          502,
        )
      }

      return {
        reply: content,
        provider: 'gemini',
        model: options.model,
      }
    },
  }
}

function extractGeminiReply(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null
  const candidates = (payload as { candidates?: unknown }).candidates
  if (!Array.isArray(candidates) || candidates.length === 0) return null
  const content = (candidates[0] as { content?: unknown }).content
  if (typeof content !== 'object' || content === null) return null
  const parts = (content as { parts?: unknown }).parts
  if (!Array.isArray(parts) || parts.length === 0) return null
  const joined = parts
    .map((part) =>
      typeof part === 'object' && part !== null
        ? (part as { text?: unknown }).text
        : '',
    )
    .filter((text): text is string => typeof text === 'string')
    .join('')
    .trim()
  return joined.length > 0 ? joined : null
}
