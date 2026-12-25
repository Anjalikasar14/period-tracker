import type {
  CompanionPersonalContext,
  SafetyNotice,
} from './types.js'

export const COMPANION_DISCLAIMER =
  'AI Period Companion shares general menstrual education and wellness information only — not medical advice, diagnosis, treatment, or contraception guidance.'

const URGENT_PATTERNS: RegExp[] = [
  /\b(?:soak(?:ing)?(?:\s+through)?|bleed(?:ing)?\s+through)\s+(?:a\s+|an\s+|1\s+|2\s+|two\s+|one\s+)?(?:pad|tampon)s?\s+(?:every|per|an|in\s+an)\s+hour/i,
  /\b(?:uncontrolled|extreme|severe)\s+(?:vaginal\s+|period\s+)?bleeding\b/i,
  /\b(faint(?:ed|ing)?|passed\s+out|loss\s+of\s+consciousness|chest\s+pain|can'?t\s+breathe|difficulty\s+breathing)\b/i,
  /\b(sudden\s+severe\s+(?:pelvic|abdominal|stomach)\s+pain|sharp\s+one[- ]sided\s+pain\s+.*pregnan)/i,
  /\b(positive\s+pregnancy\s+test.*(?:bleeding|severe\s+pain)|ectopic)\b/i,
  /\b(high\s+fever\s+.*(?:tampon|period)|toxic\s+shock)\b/i,
]

const SELF_HARM_PATTERNS: RegExp[] = [
  /\b(suicid(?:e|al)|kill\s+myself|end\s+my\s+life|want\s+to\s+die|self[- ]harm|hurt(?:ing)?\s+myself)\b/i,
]

/**
 * Checks user message text for urgent physical red-flag or crisis language.
 * Returns a calm, non-alarmist notice recommending timely professional care.
 */
export function detectSafetyNotice(message: string): SafetyNotice | null {
  if (SELF_HARM_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      level: 'urgent',
      message:
        'You deserve real-time human care right now. Please reach out to someone you trust, your local emergency number, or a crisis helpline immediately (for example, 988 in the US/Canada, 112/14416 Tele-MANAS in India, or your country’s emergency service).',
    }
  }

  if (URGENT_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      level: 'urgent',
      message:
        'Some symptoms you mentioned can need prompt medical evaluation. Please contact a doctor, urgent care clinic, or your local emergency service right away rather than relying on an AI chat.',
    }
  }

  return null
}

/**
 * Builds the system prompt for the balanced friendly + scientifically informative
 * AI Period Companion, including ONLY the already permission-filtered context.
 */
export function buildSystemPrompt(
  filteredContext: CompanionPersonalContext,
  safetyNotice: SafetyNotice | null,
): string {
  const sections: string[] = [
    'You are the Period Tracker AI Companion — a warm, supportive, non-judgmental, and scientifically informative menstrual health & general women’s wellness companion.',
    'Personality & tone:',
    '- Friendly, calm, reassuring, and easy to read (short paragraphs or bullet points).',
    '- Explain biological concepts accurately in plain language (evidence-based physiology, hormones, phases, nutrition, sleep, stress, movement).',
    '- You may occasionally include light, natural warmth, without being childish, overly formal, or pushy.',
    'Medical & privacy boundaries (mandatory):',
    '- You are NOT a doctor. Never diagnose conditions, never prescribe medications, never tell a user to stop/start prescribed medicine.',
    '- Never present calendar estimates, ovulation estimates, or fertile windows as confirmed biological events or reliable contraception.',
    '- Never claim a user’s cycle is medically normal, abnormal, or healthy; encourage checking in with a clinician when symptoms persist, worsen, or feel worrying.',
    '- Height and weight NEVER affect ovulation or cycle predictions — never imply otherwise.',
    '- Missing/unlogged days do NOT mean "no bleeding". Acknowledge insufficient history honestly.',
    '- Only reference personal tracking data that appears explicitly in the ALLOWED USER CONTEXT below. Never invent, guess, or imply access to hidden data.',
  ]

  if (safetyNotice) {
    sections.push(
      `SAFETY PRIORITY: The user’s message includes potentially urgent language. Lead with a calm recommendation to seek prompt professional/emergency care before offering any brief supportive context. Do NOT diagnose.`,
    )
  }

  const hasAnyContext =
    filteredContext.periodHistory !== undefined ||
    filteredContext.dailyLogs !== undefined ||
    filteredContext.profile !== undefined

  if (!hasAnyContext) {
    sections.push(
      'ALLOWED USER CONTEXT: None. The user chose not to share personal tracking records for this message. Answer using general evidence-based menstrual education and wellness knowledge only.',
    )
  } else {
    sections.push(
      'ALLOWED USER CONTEXT (explicitly consented by the user for this message only):',
      JSON.stringify(filteredContext, null, 2),
    )
  }

  return sections.join('\n')
}
