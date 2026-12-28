import type { SaveDataV2 } from '../game/types';

export type CharacterId = 'cat' | 'bunny' | 'mochi' | 'bear' | 'toast' | 'frog' | 'puppy' | 'onigiri' | 'pig' | 'pancake' | 'penguin' | 'panda';
export interface Character { id: CharacterId; name: string; level: number; items: readonly [string, string, string, string]; }

/** The pictures a player can collect. Codes store the position, so only add to the end. */
export const CHARACTERS: readonly Character[] = [
  { id: 'cat', name: 'Cat', level: 1, items: ['Ribbon', 'Fish clip', 'Bell collar', 'Midnight coat'] },
  { id: 'bunny', name: 'Bunny', level: 1, items: ['Carrot clip', 'Blossom', 'Beret', 'Cocoa coat'] },
  { id: 'mochi', name: 'Mochi', level: 1, items: ['Strawberry', 'Leaf wrap', 'Mandarin', 'Matcha'] },
  { id: 'bear', name: 'Bear', level: 2, items: ['Honey', 'Bow tie', 'Bee friend', 'Polar coat'] },
  { id: 'toast', name: 'Toast', level: 4, items: ['Butter', 'Jam', 'Fried egg', 'Puppy ears'] },
  { id: 'frog', name: 'Frog', level: 6, items: ['Sprout', 'Lily pad', 'Rain hat', 'Strawberry frog'] },
  { id: 'puppy', name: 'Puppy', level: 8, items: ['Bone clip', 'Bandana', 'Ball cap', 'Husky coat'] },
  { id: 'onigiri', name: 'Onigiri', level: 10, items: ['Pickled plum', 'Seaweed scarf', 'Prawn', 'Cat ears'] },
  { id: 'pig', name: 'Pig', level: 12, items: ['Daisy', 'Party hat', 'Cherry cream', 'Truffle spots'] },
  { id: 'pancake', name: 'Pancake', level: 15, items: ['Butter', 'Blueberries', 'Chocolate', 'Bear ears'] },
  { id: 'penguin', name: 'Penguin', level: 18, items: ['Woolly scarf', 'Earmuffs', 'Chef hat', 'Chick coat'] },
  { id: 'panda', name: 'Panda', level: 22, items: ['Bamboo', 'Noodle bowl', 'Nightcap', 'Rosy coat'] },
];
/** Matches played as a character to earn each of its items. */
export const ITEM_MATCHES = [2, 5, 10, 20] as const;

export const ownsCharacter = (s: SaveDataV2, i: number): boolean => s.progression.level >= CHARACTERS[i].level;
/** Item 0 is no item. */
export const ownsItem = (s: SaveDataV2, i: number, item: number): boolean => item === 0 || (ownsCharacter(s, i) && s.plays[CHARACTERS[i].id] >= ITEM_MATCHES[item - 1]);

/** Names everything collected so far, so a match can announce what it added. */
export const collection = (s: SaveDataV2): string[] => CHARACTERS.flatMap((c, i) => [
  ...(ownsCharacter(s, i) ? [`New character: ${c.name}`] : []),
  ...c.items.filter((_, n) => ownsItem(s, i, n + 1)).map((item) => `New item for ${c.name}: ${item}`),
]);
