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
      } catch (error) {
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        throw new ProviderRequestError(
          isTimeout
            ? 'Gemini API request timed out. Please try again.'
            : 'Could not reach the configured Gemini API. Check your network and try again.',
          isTimeout ? 504 : 502,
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

      const extracted = extractGeminiReply(payload)
      if (!extracted.ok) {
        throw new ProviderRequestError(extracted.message, 502)
      }

      return {
        reply: extracted.reply,
        provider: 'gemini',
        model: options.model,
      }
    },
  }
}

function extractGeminiReply(
  payload: unknown,
): { ok: true; reply: string } | { ok: false; message: string } {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, message: 'Gemini API returned an empty response.' }
  }
  const promptFeedback = (payload as { promptFeedback?: { blockReason?: unknown } })
    .promptFeedback
  if (promptFeedback?.blockReason) {
    return {
      ok: false,
      message:
        'The AI provider declined to respond to this prompt for safety reasons. Please rephrase your question calmly.',
    }
  }
  const candidates = (payload as { candidates?: unknown }).candidates
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { ok: false, message: 'Gemini API returned an empty response.' }
  }
  const firstCandidate = candidates[0] as {
    finishReason?: unknown
    content?: unknown
  }
  if (firstCandidate.finishReason === 'SAFETY') {
    return {
      ok: false,
      message:
        'The AI provider declined to share a response for safety reasons. Please rephrase your question or speak with a healthcare professional.',
    }
  }
  const content = firstCandidate.content
  if (typeof content !== 'object' || content === null) {
    return { ok: false, message: 'Gemini API returned an empty response.' }
  }
  const parts = (content as { parts?: unknown }).parts
  if (!Array.isArray(parts) || parts.length === 0) {
    return { ok: false, message: 'Gemini API returned an empty response.' }
  }
  const joined = parts
    .map((part) =>
      typeof part === 'object' && part !== null
        ? (part as { text?: unknown }).text
        : '',
    )
    .filter((text): text is string => typeof text === 'string')
    .join('')
    .trim()
  return joined.length > 0
    ? { ok: true, reply: joined }
    : { ok: false, message: 'Gemini API returned an empty response.' }
}
