import {
  ProviderNotConfiguredError,
  type CompanionAIProvider,
  type ProviderGenerateOutput,
} from './types.js'

export function createUnconfiguredProvider(reason?: string): CompanionAIProvider {
  const statusMessage =
    reason ??
    'AI provider is not configured on the server yet. Set AI_PROVIDER, AI_API_KEY, and optionally AI_MODEL in apps/api/.env to enable live responses.'

  return {
    id: 'none',
    model: null,
    isConfigured: false,
    statusMessage,
    async generateReply(): Promise<ProviderGenerateOutput> {
      throw new ProviderNotConfiguredError(statusMessage)
    },
  }
}
