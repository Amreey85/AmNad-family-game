/**
 * The Little Explorers universe: every world a child can visit from the map.
 * Adding a world = one entry here + a landmark + (when playable) a scene.
 */
export type WorldId = 'abc' | 'numbers' | 'safari' | 'rescue' | 'ocean' | 'town' | 'art' | 'music';

export interface WorldDef {
  id: WorldId;
  name: { en: string; ms: string };
  colour: string;
  /** 'play' = open now; 'soon' = visible on the map, says it is being built. */
  status: 'play' | 'soon';
  /** Learning areas covered (parent area). */
  areas: string[];
}

export const WORLDS: WorldDef[] = [
  { id: 'abc', name: { en: 'ABC Adventure', ms: 'Pengembaraan ABC' }, colour: '#FF5D73', status: 'play', areas: ['Letters', 'Phonics', 'Vocabulary', 'Listening'] },
  { id: 'numbers', name: { en: 'Number Kingdom', ms: 'Kerajaan Nombor' }, colour: '#9B5DE5', status: 'play', areas: ['Counting 1-20', 'Shapes', 'Colours'] },
  { id: 'safari', name: { en: 'Animal Safari', ms: 'Safari Haiwan' }, colour: '#FF9F1C', status: 'play', areas: ['Animals', 'Animal sounds', 'Nature'] },
  { id: 'rescue', name: { en: 'Rescue Heroes City', ms: 'Bandar Wira Penyelamat' }, colour: '#3A86FF', status: 'play', areas: ['Helping others', 'Movement', 'Kindness'] },
  { id: 'ocean', name: { en: 'Ocean Discovery', ms: 'Penemuan Lautan' }, colour: '#06B6D4', status: 'play', areas: ['Sea animals', 'Colours', 'Caring for nature', 'Counting'] },
  { id: 'town', name: { en: 'Little Town', ms: 'Pekan Kecil' }, colour: '#2EC27E', status: 'play', areas: ['Community helpers', 'Road safety', 'Life skills'] },
  { id: 'art', name: { en: 'Creative Art Studio', ms: 'Studio Seni Kreatif' }, colour: '#FF6FB5', status: 'play', areas: ['Colouring', 'Colour mixing', 'Shapes', 'Building'] },
  { id: 'music', name: { en: 'Music and Dance World', ms: 'Dunia Muzik dan Tarian' }, colour: '#FFC233', status: 'play', areas: ['Rhythm', 'Melody', 'Listening', 'Movement'] },
];

export function worldDef(id: WorldId): WorldDef {
  return WORLDS.find((w) => w.id === id)!;
}
