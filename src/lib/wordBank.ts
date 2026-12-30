const PARTY_WORDS = [
  'Spaghetti Bolognese',
  'Cappuccino',
  'Avocado Toast',
  'Pineapple Pizza',
  'Rollercoaster',
  'Chocolate Croissant',
  'Guacamole',
  'Bubble Tea',
  'Trampoline',
  'Watermelon',
  'Kangaroo',
  'Octopus',
  'Parachute',
  'Flamingo',
  'Bumblebee',
  'Tiramisu',
  'Chameleon',
  'Espresso Martini',
  'Strawberry Milkshake',
  'Microwave',
  'Hedgehog',
  'Xylophone',
  'Helicopter',
  'Cinnamon Roll',
  'Thunderstorm',
  'Marshmallow',
  'Pomegranate',
  'Skateboard',
  'Dinosaur',
  'Kaleidoscope',
  'Cheeseburger',
  'Synchronized Swimming',
  'Peanut Butter',
  'Squirrel',
  'Abracadabra',
  'Steamboat Whistle',
  'Moonwalk',
  'Lasagna',
  'Tornado',
  'Oibaf',
]

export function getRandomPartyWord(exclude?: string): string {
  const pool = exclude
    ? PARTY_WORDS.filter((w) => w.toLowerCase() !== exclude.trim().toLowerCase())
    : PARTY_WORDS
  return pool[Math.floor(Math.random() * pool.length)]
}

/** 1920s gouache cartoon pigment swatches */
export const PLAYER_COLORS = [
  '#1F6DB2', // Captain Cobalt
  '#C9352B', // Sweater Crimson
  '#E5B83B', // Brass Cuff Gold
  '#2E7D3E', // Riverbank Green
  '#C45D36', // Leather Rust
  '#258496', // Harbour Teal
  '#7D438E', // Matinee Plum
  '#D68C22', // Marquee Ochre
]

const LIGHT_SWATCHES = new Set(['#E5B83B', '#D68C22'])

export function getContrastTextForColor(hex: string): string {
  return LIGHT_SWATCHES.has(hex.toUpperCase()) ? '#15141A' : '#FAF6EC'
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
