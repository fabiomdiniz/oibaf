export type CategoryId =
  | 'pt-3-words'
  | 'en-3-words'
  | 'br-celebrity'
  | 'pt-proverbs'
  | 'en-proverbs'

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
]

/**
 * Curated offline/fallback bank per category so Oibaf stays 100% playable
 * even offline or before GOOGLE_GENERATIVE_AI_API_KEY is configured.
 */
export const FALLBACK_PROMPTS: Record<CategoryId, string[]> = {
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

// In-memory prefetch queues and session deduplication per category
const promptQueues = new Map<CategoryId, string[]>()
const seenByCategory = new Map<CategoryId, Set<string>>()
const inflightFetches = new Map<CategoryId, Promise<void>>()

function getSeenSet(category: CategoryId): Set<string> {
  let set = seenByCategory.get(category)
  if (!set) {
    set = new Set<string>()
    seenByCategory.set(category, set)
  }
  return set
}

function getQueue(category: CategoryId): string[] {
  let q = promptQueues.get(category)
  if (!q) {
    q = []
    promptQueues.set(category, q)
  }
  return q
}

function pickLocalFallback(category: CategoryId): string {
  const seen = getSeenSet(category)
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

async function fetchBatchFromApi(category: CategoryId): Promise<void> {
  const existing = inflightFetches.get(category)
  if (existing) return existing

  const promise = (async () => {
    try {
      const seen = Array.from(getSeenSet(category)).slice(-40)
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, exclude: seen, count: 15 }),
      })
      if (!res.ok) return
      const payload = (await res.json()) as { items?: unknown; source?: string }
      if (!Array.isArray(payload.items)) return

      const seenSet = getSeenSet(category)
      const queue = getQueue(category)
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
      inflightFetches.delete(category)
    }
  })()

  inflightFetches.set(category, promise)
  return promise
}

/**
 * Warms up the AI queue in the background when a user picks a category.
 */
export function prefetchCategory(category: CategoryId): void {
  const queue = getQueue(category)
  if (queue.length < 4) {
    void fetchBatchFromApi(category)
  }
}

/**
 * Returns the next prompt for the chosen category.
 * Instant (0ms) when prefetched; otherwise awaits one fast AI batch and falls back cleanly.
 */
export async function getNextCategoryPrompt(
  category: CategoryId,
): Promise<{ prompt: string; fromAi: boolean }> {
  const queue = getQueue(category)
  const seen = getSeenSet(category)

  if (queue.length === 0) {
    await fetchBatchFromApi(category)
  }

  if (queue.length > 0) {
    const next = queue.shift()!
    seen.add(next.toLowerCase())
    if (queue.length < 4) {
      void fetchBatchFromApi(category)
    }
    return { prompt: next, fromAi: true }
  }

  return { prompt: pickLocalFallback(category), fromAi: false }
}
