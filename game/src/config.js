// Lantern Labyrinth tuning: one place for every number the game balances on.
export const VIEW = { width: 1280, height: 720 };
export const TILE = 48;
export const STEP = 1 / 60;

export const LEVELS = [
  { name: 'The Threshold', cols: 17, rows: 13, sentries: 1, gems: 8, oils: 2, portals: false, lever: false, par: 75 },
  { name: 'Drowned Halls', cols: 21, rows: 15, sentries: 2, gems: 10, oils: 3, portals: true, lever: true, par: 95 },
  { name: 'The Ember Vault', cols: 25, rows: 17, sentries: 3, gems: 12, oils: 3, portals: true, lever: true, par: 115 },
  { name: 'Gallery of Echoes', cols: 29, rows: 19, sentries: 4, gems: 14, oils: 4, portals: true, lever: true, par: 135 },
  { name: 'The Hollow Heart', cols: 33, rows: 21, sentries: 5, gems: 16, oils: 4, portals: true, lever: true, par: 160 },
];

export const DIFFICULTIES = [
  { id: 'cozy', label: 'Cozy', sentrySpeed: 2.1, chaseSpeed: 2.9, oilDrain: 0.55, light: 6.4, sight: 4.2 },
  { id: 'standard', label: 'Standard', sentrySpeed: 2.7, chaseSpeed: 3.7, oilDrain: 0.85, light: 5.7, sight: 5.0 },
  { id: 'nightmare', label: 'Nightmare', sentrySpeed: 3.4, chaseSpeed: 4.6, oilDrain: 1.2, light: 4.9, sight: 5.8 },
];

export const PLAYER = { speed: 4.6, radius: 0.32, hearts: 3 };
export const SCORE = { gem: 50, shard: 250, oil: 25, heart: 100, clear: 500, noHit: 300, parSecond: 5 };
export const SHARDS_PER_LEVEL = 3;
export const OIL_MAX = 100;
export const OIL_FLASK = 38;
