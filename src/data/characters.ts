import type { CharacterId, SalemCharacter } from '@/types/game'

export const SALEM_CHARACTERS: readonly SalemCharacter[] = [
  {
    id: 'abigail-williams',
    name: 'Abigail Williams',
    accentColor: '#8b2e2e'
  },
  {
    id: 'cotton-mather',
    name: 'Cotton Mather',
    accentColor: '#3e5469'
  },
  {
    id: 'george-burroughs',
    name: 'George Burroughs',
    accentColor: '#4c6148'
  },
  {
    id: 'giles-corey',
    name: 'Giles Corey',
    accentColor: '#7a5a3a'
  },
  {
    id: 'john-proctor',
    name: 'John Proctor',
    accentColor: '#5c4938'
  },
  {
    id: 'martha-corey',
    name: 'Martha Corey',
    accentColor: '#6b4c6e'
  },
  {
    id: 'mary-warren',
    name: 'Mary Warren',
    accentColor: '#8c6d46'
  },
  {
    id: 'rebecca-nurse',
    name: 'Rebecca Nurse',
    accentColor: '#3f635c'
  },
  {
    id: 'samuel-parris',
    name: 'Samuel Parris',
    accentColor: '#383d4f'
  },
  {
    id: 'sarah-good',
    name: 'Sarah Good',
    accentColor: '#6d574b'
  },
  {
    id: 'tituba',
    name: 'Tituba',
    accentColor: '#593d5e'
  },
  {
    id: 'william-phips',
    name: 'William Phips',
    accentColor: '#785e2f'
  }
]

export function getAvatarNumber(characterId: CharacterId): number {
  const index = SALEM_CHARACTERS.findIndex((character) => character.id === characterId)
  if (index === -1) {
    throw new Error(`Unknown Salem character: ${characterId}`)
  }
  return index + 1
}
