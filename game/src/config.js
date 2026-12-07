// Sunday League — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One match: a single 2-minute half, first to the final whistle. */
export const MATCH_SECONDS = 120;

export const VIEW = { width: 1280, height: 720 };

/** The pitch sits inside the stands; the HUD bar lives above it. */
export const HUD_H = 64;
export const PITCH = { x: 80, y: 104, w: 1120, h: 520 };
export const GOAL = { mouth: 150, depth: 26, post: 6 };
export const GOAL_Y0 = PITCH.y + PITCH.h / 2 - GOAL.mouth / 2;
export const GOAL_Y1 = PITCH.y + PITCH.h / 2 + GOAL.mouth / 2;

export const BALL = { radius: 8, friction: 1.15, airFriction: 0.22, gravity: 1500, maxSpeed: 980 };

export const PLAYER = {
  radius: 13,
  jog: 168,
  sprint: 238,
  carrierFactor: 0.92,
  tiredFactor: 0.8,
  accel: 1500,
  trapRadius: 19,
  tackleRadius: 18,
  tackleTime: 0.32,
  /** A keeper parries a fast ball inside this radius of his gloves. */
  saveRadius: 40,
  diveSpeed: 360,
  diveAccel: 4200,
};

/** Pass / shot tuning. */
export const KICK = {
  passBase: 430,
  passPerDist: 0.35,
  passMax: 720,
  shootBase: 440,
  shootCharge: 320,
  shootRise: 300,
  chargeTime: 0.9,
  gkPunt: 640,
};

/** Stamina: 0-100. Sprint drains, jogging recovers. Below 30 a player is tired. */
export const STAMINA = { max: 100, drain: 24, regen: 13, tiredAt: 30 };

export const TEAMS = {
  home: { key: 'home', name: 'Ember FC', short: 'EMBER', kit: '#d23b3b', stripe: '#f5f0e6', trim: '#7e1d1d', attacks: 1 },
  away: { key: 'away', name: 'Harbour Utd', short: 'HARBOUR', kit: '#0f8a8a', stripe: '#eaf6f6', trim: '#065252', attacks: -1 },
};

/** Formation fractions of the pitch (from the team's own goal line, 0 = own line). */
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.27, y: 0.26 },
  { role: 'DF', x: 0.27, y: 0.74 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.72, y: 0.5 },
];

export const PALETTE = {
  surround: '#12351f',
  stand: '#1d4a2c',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  hud: '#101820',
  hudEdge: '#233140',
  text: '#f2f5f0',
  muted: '#9fb3a8',
  gold: '#f2c94c',
  ball: '#f8f8f2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const CROWD_COLOURS = ['#e8e4d8', '#d23b3b', '#0f8a8a', '#f2c94c', '#7fb3d5', '#e08a3c', '#c9c9c9'];
