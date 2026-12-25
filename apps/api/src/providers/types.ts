import type { ConversationTurn } from '../types.js'

export type ProviderGenerateInput = {
  systemPrompt: string
  history: ConversationTurn[]
  message: string
}

export type ProviderGenerateOutput = {
  reply: string
  provider: string
  model: string | null
}

export type CompanionAIProvider = {
  readonly id: string
  readonly model: string | null
  readonly isConfigured: boolean
  readonly statusMessage: string
  generateReply(input: ProviderGenerateInput): Promise<ProviderGenerateOutput>
}

export class ProviderNotConfiguredError extends Error {
  readonly code = 'PROVIDER_NOT_CONFIGURED'

  constructor(message: string) {
    super(message)
    this.name = 'ProviderNotConfiguredError'
  }
}

export class ProviderRequestError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode = 502) {
    super(message)
    this.name = 'ProviderRequestError'
    this.statusCode = statusCode
  }
}
