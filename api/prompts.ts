import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { z } from 'zod'

const CategorySchema = z.enum([
  'pt-3-words',
  'en-3-words',
  'br-celebrity',
  'pt-proverbs',
  'en-proverbs',
  'custom',
])

const RequestSchema = z.object({
  category: CategorySchema,
  customTheme: z.string().trim().max(80).optional(),
  exclude: z.array(z.string().max(80)).max(60).optional().default([]),
  count: z.number().int().min(3).max(20).optional().default(15),
})

const OutputSchema = z.object({
  items: z.array(z.string()),
})

const CATEGORY_INSTRUCTIONS: Record<
  Exclude<z.infer<typeof CategorySchema>, 'custom'>,
  string
> = {
  'pt-3-words':
    'Generate fun, vivid everyday Brazilian Portuguese (pt-BR) phrases with EXACTLY 3 words each (e.g. "Pão de queijo", "Chuva de verão", "Samba no pé"). Every item must have exactly 3 space-separated words, easy to say aloud in 2 seconds, no punctuation.',
  'en-3-words':
    'Generate fun, vivid everyday English phrases with EXACTLY 3 words each (e.g. "Peanut butter toast", "Midnight coffee run", "Cat on keyboard"). Every item must have exactly 3 space-separated words, easy to say aloud in 2 seconds, no punctuation.',
  'br-celebrity':
    'Generate widely recognizable Brazilian celebrities, TV hosts, musicians, actors, and sports icons (e.g. "Hebe Camargo", "Silvio Santos", "Ana Maria Braga", "Ivete Sangalo", "Zeca Pagodinho", "Ayrton Senna"). Mix classic legends and contemporary stars, 1 to 3 words each, universally known in Brazil.',
  'pt-proverbs':
    'Generate well-known Brazilian Portuguese (pt-BR) everyday proverbs and popular sayings (e.g. "Água mole em pedra dura", "Quem canta seus males espanta", "Cada macaco no seu galho"). Keep each concise (4 to 8 words max) so it can be recorded in under 4 seconds.',
  'en-proverbs':
    'Generate well-known everyday English proverbs and idioms (e.g. "Bite the bullet", "A penny for your thoughts", "Spill the beans", "Every cloud has a silver lining"). Keep each concise (3 to 7 words max) so it can be recorded in under 4 seconds.',
}

// Lightweight per-instance IP sliding-window rate limiter
const hits = new Map<string, number[]>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_REQUESTS_PER_WINDOW = 30

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((ts) => now - ts < WINDOW_MS)
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  return false
}

interface VercelReq {
  method?: string
  body?: unknown
  headers?: Record<string, string | string[] | undefined>
}

interface VercelRes {
  status: (code: number) => VercelRes
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const forwarded = req.headers?.['x-forwarded-for']
  const ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || 'unknown'

  if (isRateLimited(ip)) {
    return res.status(429).json({ items: [], source: 'rate-limited' })
  }

  const parsed = RequestSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid request body' })
  }

  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return res.status(200).json({ items: [], source: 'unconfigured' })
  }

  const { category, customTheme, exclude, count } = parsed.data
  const safeCustomTheme = customTheme?.replace(/[\r\n]+/g, ' ').trim() ?? ''

  if (category === 'custom' && safeCustomTheme.length < 2) {
    return res.status(400).json({ error: 'Custom theme is required' })
  }

  const excludeLower = new Set(exclude.map((e) => e.toLowerCase().trim()))

  const exclusionLine =
    exclude.length > 0
      ? `\nDo NOT repeat or closely paraphrase any of these already-used items: ${exclude.join(', ')}.`
      : ''

  const categoryDirective =
    category === 'custom'
      ? `The players chose this custom category theme: "${safeCustomTheme}". Generate widely recognizable, entertaining items strictly matching that theme (1 to 5 words each, easy to say aloud in 2 to 4 seconds, no numbering or trailing punctuation). Match the language of the custom theme itself (e.g., if written in Portuguese, reply in Brazilian Portuguese; if in English or another language, reply in that language).`
      : CATEGORY_INSTRUCTIONS[category]

  try {
    const { output } = await generateText({
      model: google('gemini-3.5-flash-lite'),
      output: Output.object({ schema: OutputSchema }),
      temperature: 1.0,
      prompt: `You are generating voice-recording prompts for a reverse-audio party game called Oibaf.
${categoryDirective}
Return ${count} diverse, fun, distinct items that sound entertaining when played backwards.${exclusionLine}`,
    })

    let items = (output?.items ?? [])
      .map((s) => s.trim().replace(/^["'•\-\d.)\s]+|["'.!?]+$/g, '').trim())
      .filter((s) => s.length >= 2 && s.length <= 60)
      .filter((s) => !excludeLower.has(s.toLowerCase()))

    // Enforce exact 3-word rule for the two 3-word phrase categories
    if (category === 'pt-3-words' || category === 'en-3-words') {
      items = items.filter((s) => s.split(/\s+/).length === 3)
    }

    // Deduplicate case-insensitively
    const unique: string[] = []
    const seen = new Set<string>()
    for (const item of items) {
      const k = item.toLowerCase()
      if (!seen.has(k)) {
        seen.add(k)
        unique.push(item)
      }
    }

    return res.status(200).json({ items: unique, source: 'gemini' })
  } catch (err) {
    console.error('[/api/prompts] Gemini error:', err)
    return res.status(200).json({ items: [], source: 'fallback' })
  }
}
