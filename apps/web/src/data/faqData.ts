export type FaqItem = {
  id: string
  question: string
  answer: string
}

export type FaqCategory = {
  id: 'about' | 'tracking' | 'ask-ai' | 'privacy'
  title: string
  description: string
  items: FaqItem[]
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: 'about',
    title: 'About HerSpace',
    description: 'What HerSpace is and how it supports your daily routine.',
    items: [
      {
        id: 'what-is-herspace',
        question: 'What is HerSpace?',
        answer:
          'HerSpace is a calm, personal women’s wellness and cycle-tracking journal. It helps you log your periods, daily flow, mood, and symptoms, view simple insights from your own history, and explore cycle education with Ask AI — all at your own pace.',
      },
      {
        id: 'how-herspace-works',
        question: 'How does HerSpace work?',
        answer:
          'Start by tapping “Log Period” on the Dashboard calendar to tick the dates of your period, or tap any day to record flow, mood, and symptoms. As you log more dates, HerSpace calculates cycle lengths, highlights upcoming estimated windows, and builds Insights solely from the data you entered.',
      },
      {
        id: 'is-medical-app',
        question: 'Is HerSpace a medical application?',
        answer:
          'No. HerSpace is an educational and personal wellness tracking tool, not a medical device or healthcare service. Cycle forecasts, ovulation windows, and Ask AI replies are informational estimates only — they cannot diagnose conditions and must not be used as contraception or medical advice.',
      },
    ],
  },
  {
    id: 'tracking',
    title: 'Period Tracking',
    description: 'Clear, honest answers about logging, cycle math, and phases.',
    items: [
      {
        id: 'how-log-period',
        question: 'How do I log my period?',
        answer:
          'On the Dashboard calendar, click “Log Period”. Existing saved period dates appear pre-ticked. Tap eligible past or current dates to tick or untick them, then click Save. If you edit or remove dates belonging to an existing period, HerSpace shows a summary and asks you to confirm before saving. Daily flow, mood, and symptoms are never deleted when you update period dates.',
      },
      {
        id: 'how-cycle-lengths-calculated',
        question: 'How are cycle lengths calculated?',
        answer:
          'One cycle length is counted from the start date of one period to the start date of the next distinct period (not between days inside the same period). Overlapping legacy records are excluded from averages so bogus intervals are never shown. When you have 1 completed cycle, HerSpace labels it “Recorded cycle length”; for 2 or more, it averages up to your last 6 completed cycles.',
      },
      {
        id: 'how-accurate-predictions',
        question: 'How accurate are period predictions?',
        answer:
          'Predictions are calendar-based estimates, not guarantees. Real bodies shift because of stress, sleep, illness, travel, hormones, and many other factors. With limited history (or no completed cycles yet), HerSpace shows a clearly labelled low-confidence estimate or rough default/preference range. Even consistent historical patterns do not guarantee exact future dates.',
      },
      {
        id: 'what-is-ovulation',
        question: 'What is ovulation?',
        answer:
          'Ovulation is when an ovary releases an egg, typically occurring roughly 12 to 16 days before the next period starts in many cycles — though exact timing varies from person to person and cycle to cycle. HerSpace’s ovulation marker is strictly a calendar estimate (never biologically confirmed). You can hide ovulation estimates anytime in My Profile.',
      },
      {
        id: 'what-is-fertile-window',
        question: 'What is the fertile window?',
        answer:
          'The fertile window is the span of days leading up to and including ovulation when pregnancy is most likely if an egg is released. HerSpace shows an estimated fertile window based purely on calendar dates. Because ovulation timing can shift unexpectedly, never rely on calendar estimates to prevent or guarantee pregnancy.',
      },
      {
        id: 'what-is-pms',
        question: 'What is PMS?',
        answer:
          'Premenstrual syndrome (PMS) refers to physical or emotional changes — such as cramps, bloating, fatigue, tender breasts, headaches, cravings, or mood shifts — that can happen in the days before a period starts as hormone levels change. Tracking symptoms daily helps you notice your own patterns over time. If symptoms feel severe or disruptive, check in with a healthcare professional.',
      },
      {
        id: 'why-period-late',
        question: 'Why might my period be late?',
        answer:
          'A period can arrive later than estimated for many everyday reasons, including stress, changes in sleep or routine, travel, intense exercise, illness, natural cycle variation, hormonal changes, or pregnancy. Because HerSpace cannot diagnose causes, consider taking a test or speaking with a doctor if a period is significantly late, unexpectedly missed, or paired with concerning symptoms.',
      },
    ],
  },
  {
    id: 'ask-ai',
    title: 'Ask AI',
    description: 'How Ask AI works and how you stay in control of your data.',
    items: [
      {
        id: 'what-is-ask-ai',
        question: 'What is Ask AI?',
        answer:
          'Ask AI is HerSpace’s floating chat assistant for friendly, science-informed menstrual health education and general women’s wellness questions. Tap the “Ask AI” pill button in the bottom-right corner from any page to open it.',
      },
      {
        id: 'how-ask-ai-works',
        question: 'How does Ask AI work?',
        answer:
          'Your question is sent from your browser to the HerSpace backend API (apps/api), which validates the request, independently filters any personal context based on your permission flags, checks for urgent safety keywords, and forwards the request to the configured server-side AI provider (such as Gemini or an OpenAI-compatible API). API keys never live in the frontend. If no provider is configured on the server yet, Ask AI honestly displays “Not configured” instead of faking replies.',
      },
      {
        id: 'ask-ai-general-questions',
        question: 'Can Ask AI answer general menstrual health questions?',
        answer:
          'Yes! You can ask general educational questions about cycle phases, cramps, sleep, nutrition, stress, PMS, and everyday wellness without sharing any personal tracking records.',
      },
      {
        id: 'ask-ai-personal-info',
        question: 'What personal information can Ask AI access?',
        answer:
          'Only the categories you explicitly turn ON: (1) Period history & cycle summary (period dates, cycle lengths, summaries & predictions), (2) Daily logs (up to 14 explicitly logged days of flow, mood & symptoms — never unlogged days), and (3) Profile & cycle preferences (display name, usual defaults, regularity, and optional height/weight). Note: height and weight are never used in cycle or ovulation math.',
      },
      {
        id: 'ask-ai-without-sharing',
        question: 'Can I use Ask AI without sharing personal data?',
        answer:
          'Absolutely. All three permissions start OFF by default. In the first-time privacy check modal, you can continue with 0/3 selected — no personal tracking context is sent to the backend or AI provider when permissions are off.',
      },
      {
        id: 'change-ai-permissions',
        question: 'How do I change my AI permissions?',
        answer:
          'Open Ask AI, expand “Permissions & Status”, and toggle any of the three checkboxes — or click “Review privacy check” to reopen the full consent modal. Changes save immediately and take effect on your very next message; turning a permission OFF stops sharing that category right away.',
      },
      {
        id: 'ask-ai-diagnoses',
        question: 'Does Ask AI provide medical diagnoses?',
        answer:
          'No. Ask AI cannot diagnose medical conditions, prescribe treatments, confirm pregnancy, or replace a clinician. For urgent symptoms (such as heavy bleeding soaking through a pad every hour, fainting, chest pain, or crisis thoughts), HerSpace flags a safety notice encouraging immediate real-time medical or emergency care.',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy and Data',
    description: 'Honest details about storage, backups, and deleting your data.',
    items: [
      {
        id: 'where-data-stored',
        question: 'Where is my personal data stored?',
        answer:
          'By default, your periods, daily check-ins, and profile live locally in your browser’s localStorage (schema v4, plain unencrypted text). Ask AI chat history and permissions live under a separate browser storage key so clearing chat never touches your periods. If your deployment connects Supabase and you sign in, data also syncs to your private PostgreSQL account protected by Row-Level Security (auth.uid() = user_id). Typography uses Google Fonts (Fraunces and Plus Jakarta Sans), which make standard font requests without health data.',
      },
      {
        id: 'is-info-shared-with-ai',
        question: 'Is my information shared with AI?',
        answer:
          'Only if you explicitly opt in for each category. Opening Ask AI alone sends zero personal tracking data. When you send a message, both the frontend context builder and the backend server filter out every unselected category before building the prompt.',
      },
      {
        id: 'how-download-backup',
        question: 'How do I download my backup?',
        answer:
          'Go to Settings → “Download & Restore Backup” and click “Download my backup”. Your browser will save a copy of your HerSpace records, daily check-ins, and profile to your device. Remember that backup files are stored in plain, unencrypted text, so keep yours in a safe, private folder.',
      },
      {
        id: 'how-restore-backup',
        question: 'How do I restore my backup?',
        answer:
          'Go to Settings → “Download & Restore Backup”, click “Restore my backup”, and pick a previously saved HerSpace backup file. HerSpace validates the file and shows a full preview (including any skipped or adjusted entries) before asking you to confirm. Restoring replaces your current browser dataset — cancelling leaves existing data untouched.',
      },
      {
        id: 'how-delete-account',
        question: 'How can I delete my account?',
        answer:
          'If you are signed in to a cloud account, open My Profile → “Delete Account & Cloud Data”, click “Delete my account”, type DELETE to confirm, and confirm again. The backend verifies your identity via your session token and deletes your account along with all cascading cloud rows. To erase data saved on this browser, use Settings → “Clear Local Data”.',
      },
    ],
  },
]

export function filterFaqCategories(
  categories: readonly FaqCategory[],
  rawQuery: string,
  activeCategoryId: FaqCategory['id'] | 'all' = 'all',
): FaqCategory[] {
  const query = rawQuery.trim().toLowerCase()

  return categories
    .filter(
      (category) =>
        activeCategoryId === 'all' || category.id === activeCategoryId,
    )
    .map((category) => {
      if (!query) return category
      const matchingItems = category.items.filter(
        (item) =>
          item.question.toLowerCase().includes(query) ||
          item.answer.toLowerCase().includes(query) ||
          category.title.toLowerCase().includes(query),
      )
      return { ...category, items: matchingItems }
    })
    .filter((category) => category.items.length > 0)
}
