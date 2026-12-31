export type CategoryId =
  | 'pt-3-words'
  | 'en-3-words'
  | 'br-celebrity'
  | 'pt-proverbs'
  | 'en-proverbs'
  | 'custom'

export interface PromptCategory {
  id: CategoryId
  label: string
  shortLabel: string
  lang: 'pt-BR' | 'en'
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
  {
    id: 'br-celebrity',
    label: 'Brazilian Celebrity',
    shortLabel: 'BR Celebs',
    lang: 'pt-BR',
  },
  {
    id: 'pt-3-words',
    label: '[pt-br] Phrase with 3 words',
    shortLabel: 'PT • 3 Words',
    lang: 'pt-BR',
  },
  {
    id: 'en-3-words',
    label: '[eng] Phrase with 3 words',
    shortLabel: 'EN • 3 Words',
    lang: 'en',
  },
  {
    id: 'pt-proverbs',
    label: '[pt-br] Everyday Proverbs',
    shortLabel: 'PT • Proverbs',
    lang: 'pt-BR',
  },
  {
    id: 'en-proverbs',
    label: '[eng] Everyday Proverbs',
    shortLabel: 'EN • Proverbs',
    lang: 'en',
  },
  {
    id: 'custom',
    label: 'Custom Theme (AI)',
    shortLabel: 'Custom AI',
    lang: 'en',
  },
]

/**
 * Curated offline/fallback bank per category so Oibaf stays 100% playable
 * even offline or before GOOGLE_GENERATIVE_AI_API_KEY is configured.
 */
export const FALLBACK_PROMPTS: Record<Exclude<CategoryId, 'custom'>, string[]> = {
  'br-celebrity': [
    'Hebe Camargo',
    'Silvio Santos',
    'Ana Maria Braga',
    'Xuxa Meneghel',
    'Fausto Silva',
    'Ivete Sangalo',
    'Zeca Pagodinho',
    'Ayrton Senna',
    'Fernanda Montenegro',
    'Chico Buarque',
    'Caetano Veloso',
    'Gilberto Gil',
    'Neymar Júnior',
    'Pelé',
    'Anitta',
    'Rodrigo Faro',
    'Luciano Huck',
    'Gugu Liberato',
    'Chacrinha',
    'Elis Regina',
    'Galvão Bueno',
    'Susana Vieira',
    'Wagner Moura',
    'Tatá Werneck',
    'Sabrina Sato',
    'Lázaro Ramos',
    'Alceu Valença',
    'Rita Lee',
  ],
  'pt-3-words': [
    'Pão de queijo',
    'Café com leite',
    'Chuva de verão',
    'Bolo de cenoura',
    'Água de coco',
    'Praia no domingo',
    'Suco de maracujá',
    'Arroz com feijão',
    'Gato no telhado',
    'Pôr do sol',
    'Sorvete de chocolate',
    'Pipoca na panela',
    'Futebol na rua',
    'Festa de aniversário',
    'Noite de lua',
    'Cachorro na praça',
    'Vento no rosto',
    'Música no rádio',
    'Queijo com goiabada',
    'Churrasco de família',
    'Bolo de fubá',
    'Tarde de chuva',
    'Peixe na brasa',
    'Livro na estante',
    'Samba no pé',
    'Caldo de cana',
  ],
  'en-3-words': [
    'Peanut butter toast',
    'Midnight coffee run',
    'Dancing in rain',
    'Cold pizza slice',
    'Lost my keys',
    'Sunny beach day',
    'Hot apple pie',
    'Cat on keyboard',
    'Broken alarm clock',
    'Fresh cinnamon roll',
    'Late night snack',
    'Ice cream truck',
    'Missing left sock',
    'Loud thunder clap',
    'Spicy taco night',
    'Blue rubber duck',
    'Golden sunset sky',
    'Flying paper plane',
    'Cold winter breeze',
    'Giant chocolate cake',
    'Singing in shower',
    'Warm cup tea',
    'Lucky four clover',
    'Sleepy Sunday morning',
    'Roller coaster drop',
    'Squeaky wooden floor',
  ],
  'pt-proverbs': [
    'Água mole em pedra dura',
    'Devagar se vai ao longe',
    'Antes tarde do que nunca',
    'Quem espera sempre alcança',
    'De grão em grão',
    'Casa de ferreiro espeto de pau',
    'A pressa é inimiga da perfeição',
    'Quem canta seus males espanta',
    'Filho de peixe peixinho é',
    'Cada macaco no seu galho',
    'Cavalo dado não se olha os dentes',
    'Não deixe para amanhã',
    'O barato sai caro',
    'Quem avisa amigo é',
    'Em boca fechada não entra mosca',
    'Santo de casa não faz milagre',
    'Quem semeia vento colhe tempestade',
    'Mais vale um pássaro na mão',
    'Nem tudo que reluz é ouro',
    'Saco vazio não para em pé',
    'Deus ajuda quem cedo madruga',
    'Gato escaldado tem medo de água fria',
    'A união faz a força',
    'Quem não arrisca não petisca',
  ],
  'en-proverbs': [
    'Bite the bullet',
    'Break a leg',
    'Better late than never',
    'Actions speak louder than words',
    'A penny for your thoughts',
    'Spill the beans',
    'Hit the nail on the head',
    'Practice makes perfect',
    'Time flies when having fun',
    'Every cloud has a silver lining',
    'Keep your chin up',
    'Piece of cake',
    'Once in a blue moon',
    'Under the weather',
    'The early bird catches the worm',
    'Let the cat out of the bag',
    'Kill two birds with one stone',
    'Don’t cry over spilled milk',
    'When pigs fly',
    'Cost an arm and a leg',
    'Speak of the devil',
    'Barking up the wrong tree',
    'Burn the midnight oil',
    'Steal someone’s thunder',
  ],
}

// In-memory prefetch queues and session deduplication per category (or custom theme)
const promptQueues = new Map<string, string[]>()
const seenByCategory = new Map<string, Set<string>>()
const inflightFetches = new Map<string, Promise<void>>()

function getCacheKey(category: CategoryId, customTheme?: string): string {
  if (category === 'custom') {
    return `custom:${(customTheme ?? '').trim().toLowerCase()}`
  }
  return category
}

function getSeenSet(cacheKey: string): Set<string> {
  let set = seenByCategory.get(cacheKey)
  if (!set) {
    set = new Set<string>()
    seenByCategory.set(cacheKey, set)
  }
  return set
}

function getQueue(cacheKey: string): string[] {
  let q = promptQueues.get(cacheKey)
  if (!q) {
    q = []
    promptQueues.set(cacheKey, q)
  }
  return q
}

function pickLocalFallback(category: CategoryId, customTheme?: string): string {
  if (category === 'custom') {
    return customTheme?.trim() || 'Custom Surprise'
  }
  const cacheKey = getCacheKey(category)
  const seen = getSeenSet(cacheKey)
  const pool = FALLBACK_PROMPTS[category]
  const unseen = pool.filter((item) => !seen.has(item.toLowerCase()))
  const source = unseen.length > 0 ? unseen : pool
  if (unseen.length === 0) {
    seen.clear()
  }
  const choice = source[Math.floor(Math.random() * source.length)]
  seen.add(choice.toLowerCase())
  return choice
}

async function fetchBatchFromApi(category: CategoryId, customTheme?: string): Promise<void> {
  const trimmedTheme = customTheme?.trim() ?? ''
  if (category === 'custom' && trimmedTheme.length < 2) return

  const cacheKey = getCacheKey(category, trimmedTheme)
  const existing = inflightFetches.get(cacheKey)
  if (existing) return existing

  const promise = (async () => {
    try {
      const seen = Array.from(getSeenSet(cacheKey)).slice(-40)
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          ...(category === 'custom' ? { customTheme: trimmedTheme } : {}),
          exclude: seen,
          count: 15,
        }),
      })
      if (!res.ok) return
      const payload = (await res.json()) as { items?: unknown; source?: string }
      if (!Array.isArray(payload.items)) return

      const seenSet = getSeenSet(cacheKey)
      const queue = getQueue(cacheKey)
      const queuedLower = new Set(queue.map((x) => x.toLowerCase()))

      for (const raw of payload.items) {
        if (typeof raw !== 'string') continue
        const cleaned = raw.trim()
        if (!cleaned) continue
        const key = cleaned.toLowerCase()
        if (!seenSet.has(key) && !queuedLower.has(key)) {
          queue.push(cleaned)
          queuedLower.add(key)
        }
      }
    } catch {
      // Silently fall back to curated bank when offline or API unavailable
    } finally {
      inflightFetches.delete(cacheKey)
    }
  })()

  inflightFetches.set(cacheKey, promise)
  return promise
}

/**
 * Warms up the AI queue in the background when a user picks a category.
 */
export function prefetchCategory(category: CategoryId, customTheme?: string): void {
  if (category === 'custom' && (customTheme?.trim().length ?? 0) < 2) return
  const cacheKey = getCacheKey(category, customTheme)
  const queue = getQueue(cacheKey)
  if (queue.length < 4) {
    void fetchBatchFromApi(category, customTheme)
  }
}

/**
 * Returns the next prompt for the chosen category (or custom theme).
 * Instant (0ms) when prefetched; otherwise awaits one fast AI batch and falls back cleanly.
 */
export async function getNextCategoryPrompt(
  category: CategoryId,
  customTheme?: string,
): Promise<{ prompt: string; fromAi: boolean }> {
  const cacheKey = getCacheKey(category, customTheme)
  const queue = getQueue(cacheKey)
  const seen = getSeenSet(cacheKey)

  if (queue.length === 0) {
    await fetchBatchFromApi(category, customTheme)
  }

  if (queue.length > 0) {
    const next = queue.shift()!
    seen.add(next.toLowerCase())
    if (queue.length < 4) {
      void fetchBatchFromApi(category, customTheme)
    }
    return { prompt: next, fromAi: true }
  }

  return { prompt: pickLocalFallback(category, customTheme), fromAi: false }
}
