import type { AppConfig } from '../config.js'
import { createGeminiProvider } from './geminiProvider.js'
import { createOpenAICompatibleProvider } from './openaiCompatibleProvider.js'
import type { CompanionAIProvider } from './types.js'
import { createUnconfiguredProvider } from './unconfiguredProvider.js'

export function createAIProvider(config: AppConfig): CompanionAIProvider {
  if (config.provider === 'none') {
    return createUnconfiguredProvider()
  }

  if (!config.apiKey) {
    return createUnconfiguredProvider(
      `AI_PROVIDER is set to "${config.provider}", but AI_API_KEY is missing in apps/api/.env.`,
    )
  }

  if (!config.model) {
    return createUnconfiguredProvider(
      `AI_PROVIDER is set to "${config.provider}", but AI_MODEL is missing in apps/api/.env.`,
    )
  }

  if (config.provider === 'gemini') {
    return createGeminiProvider({
      apiKey: config.apiKey,
      model: config.model,
      timeoutMs: config.timeoutMs,
    })
  }

  if (config.baseUrlError) {
    return createUnconfiguredProvider(config.baseUrlError)
  }

  return createOpenAICompatibleProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    timeoutMs: config.timeoutMs,
  })
}
