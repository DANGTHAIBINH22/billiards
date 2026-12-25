// How the table may look. Plain data: no style changes a dimension that the physics or the hand relies on.

/** `rail`: which way the table is built. `grain`: ground, dark and light streaks of the veneer. */
export const TABLES = {
  modernBlack: { shell: 'modern', grain: { ground: '#26262a', dark: '8,8,10', light: '86,86,94', strength: 0.6 } },
  modernGrey: { shell: 'modern', grain: { ground: '#4d4741', dark: '24,20,17', light: '132,124,115', strength: 1 } },
  classic: { shell: 'classic', grain: { ground: '#46342a', dark: '12,6,4', light: '128,98,72', strength: 1 } },
};

/** `bed` is the cloth itself; `far` paints the unlit table at the back of the room: its edge, its lit middle, its cushions. */
export const CLOTHS = {
  blue: { bed: '#1f639c', far: { edge: '#06203a', glow: '#1f70b4', fade: '8,36,64', cushion: '#0f4371' } },
  green: { bed: '#236c4e', far: { edge: '#062a1c', glow: '#1c7a52', fade: '8,48,32', cushion: '#0c4a31' } },
  grey: { bed: '#646a71', far: { edge: '#1c1d1f', glow: '#7b7f83', fade: '34,36,38', cushion: '#4a4d50' } },
};

export const DEFAULT_TABLE = 'modernBlack';
export const DEFAULT_CLOTH = 'blue';
