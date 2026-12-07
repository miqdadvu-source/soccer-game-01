// Team brains: pressing, support runs, goalkeeper dives, and the hero autopilot
// that drives the controlled player for screenshots and demo mode. Every choice
// comes from the world's seeded RNG, so a scene replays identically.
import { GOAL, GOAL_Y0, GOAL_Y1, PITCH, PLAYER, TEAMS } from './config.js';

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The goal a team attacks: its x and the centre of the mouth. */
export function attackGoal(team) {
  const dir = TEAMS[team].attacks;
  return { x: dir === 1 ? PITCH.x + PITCH.w : PITCH.x, y: PITCH.y + PITCH.h / 2, dir };
}

export function ownGoal(team) {
  const dir = TEAMS[team].attacks;
  return { x: dir === 1 ? PITCH.x : PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2, dir: -dir };
}

function nearestOpponent(state, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = dist(p, q);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { player: best, d: bestD };
}

/** Best teammate to pass to: inside the aim cone, forward preferred, open preferred. */
export function choosePassTarget(state, carrier, aimX, aimY) {
  const aimLen = Math.hypot(aimX - carrier.x, aimY - carrier.y) || 1;
  const ax = (aimX - carrier.x) / aimLen;
  const ay = (aimY - carrier.y) / aimLen;
  let best = null;
  let bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== carrier.team || q === carrier) continue;
    const dx = q.x - carrier.x;
    const dy = q.y - carrier.y;
    const d = Math.hypot(dx, dy) || 1;
    const dot = (dx * ax + dy * ay) / d;
    if (dot < -0.25) continue; // never pass backwards into trouble
    const opp = nearestOpponent(state, q);
    const openness = clamp((opp.d - 30) / 120, 0, 1);
    const score = dot * 2 + openness * 1.4 - d / 900 + (q.role === 'FW' ? 0.25 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

/** Where a shot goes in the mouth: the aim's height, clamped inside the posts. */
export function shootTarget(state, carrier, aimY) {
  const goal = attackGoal(carrier.team);
  const y = clamp(aimY, GOAL_Y0 + 14, GOAL_Y1 - 14);
  return { x: goal.x, y };
}

/**
 * Set every AI player's target (tx, ty), wanted speed and intent for this step.
 * `controlled` is the human player's index (or -1 when nobody is human).
 * Intents: p.intent 'shoot' | 'pass' | null, consumed by the world when the
 * carrier is AI-controlled.
 */
export function updateAI(state, dt, controlled) {
  const rng = state.rng;
  const ball = state.ball;
  const carrier = state.possession >= 0 ? state.players[state.possession] : null;
  const loose = state.possession === -1;

  for (let i = 0; i < state.players.length; i += 1) {
    const p = state.players[i];
    if (i === controlled) continue;
    p.intent = null;
    p.sprinting = false;
    const goal = attackGoal(p.team);
    const own = ownGoal(p.team);

    if (p.role === 'GK') {
      // Track the ball along the line; dive when a fast ball is closing on goal.
      // The dive starts late (inside 170 px) — a keeper has a reaction time,
      // so a well-placed shot from close in still beats him.
      let ty = clamp(PITCH.y + PITCH.h / 2 + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.72, GOAL_Y0 + 8, GOAL_Y1 - 8);
      let speed = PLAYER.jog;
      p.diving = false;
      const distToLine = Math.abs(ball.x - own.x);
      const incoming = ball.vx * own.dir > 260 && ball.z < 40 && distToLine < 260;
      if (incoming) {
        const t = (own.x - ball.x) / (ball.vx || 1);
        const yAt = ball.y + ball.vy * t;
        if (yAt > GOAL_Y0 - 30 && yAt < GOAL_Y1 + 30) {
          ty = clamp(yAt, GOAL_Y0, GOAL_Y1);
          speed = PLAYER.diveSpeed;
          p.sprinting = true;
          p.diving = true;
        }
      }
      // A slow ball in the box is the keeper's: go and claim it.
      if (loose && Math.hypot(ball.vx, ball.vy) < 300 && Math.abs(ball.x - own.x) < 130 && ball.y > GOAL_Y0 - 50 && ball.y < GOAL_Y1 + 50) {
        p.tx = ball.x;
        p.ty = ball.y;
        p.wantSpeed = PLAYER.sprint;
        p.sprinting = true;
        continue;
      }
      p.tx = own.x + own.dir * 34;
      p.ty = ty;
      p.wantSpeed = speed;
      continue;
    }

    // Outfielders.
    const fx = p.baseX;
    const fy = p.baseY;
    if (carrier && carrier.team === p.team) {
      if (state.possession === i) {
        // AI ball carrier: dribble at goal, shoot in range, pass when pressed.
        const dGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
        const press = nearestOpponent(state, p);
        if (dGoal < 240 && rng.next() < 1.8 * dt) {
          p.intent = 'shoot';
          p.shootAimY = goal.y + rng.range(-60, 60);
          p.shootPower = rng.range(0.6, 0.95);
        } else if (press.d < 46 && rng.next() < 1.6 * dt) {
          p.intent = 'pass';
          p.passAimX = goal.x;
          p.passAimY = goal.y + rng.range(-160, 160);
        }
        // Dribble toward goal, veering away from the nearest defender.
        let ty = goal.y + (p.y < goal.y ? -30 : 30) * 0.4;
        if (press.d < 70) ty = p.y + (p.y > press.player.y ? 60 : -60);
        p.tx = goal.x - goal.dir * 30;
        p.ty = clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        p.wantSpeed = PLAYER.jog * 0.98;
      } else {
        // Support run: push upfield and wide of the carrier, into space.
        const up = goal.dir * 130;
        const wide = p.role === 'FW' ? 0 : (p.baseY < PITCH.y + PITCH.h / 2 ? -70 : 70);
        p.tx = clamp(fx + (ball.x - fx) * 0.3 + up, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        p.ty = clamp(fy + (ball.y - fy) * 0.3 + wide, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        p.wantSpeed = PLAYER.jog * 0.85;
      }
    } else if (carrier) {
      // Defending: the two nearest press, the rest hold a goal-side shape.
      const pressers = state.players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a, carrier) - dist(b, carrier))
        .slice(0, 2);
      if (pressers.includes(p)) {
        p.tx = carrier.x + carrier.vx * 0.25;
        p.ty = carrier.y + carrier.vy * 0.25;
        const d = dist(p, carrier);
        p.wantSpeed = d > 130 ? PLAYER.sprint : PLAYER.jog;
        p.sprinting = d > 130;
      } else {
        p.tx = clamp(fx + (ball.x - fx) * 0.45, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        p.ty = clamp(fy + (ball.y - fy) * 0.45, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        p.wantSpeed = PLAYER.jog * 0.8;
      }
    } else {
      // Loose ball: nearest chases, the rest hold shape.
      const chasers = state.players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a, ball) - dist(b, ball));
      if (chasers[0] === p) {
        p.tx = ball.x + ball.vx * 0.15;
        p.ty = ball.y + ball.vy * 0.15;
        p.wantSpeed = PLAYER.sprint;
        p.sprinting = true;
      } else {
        p.tx = clamp(fx + (ball.x - fx) * 0.3, PITCH.x + 30, PITCH.x + PITCH.w - 30);
        p.ty = clamp(fy + (ball.y - fy) * 0.3, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        p.wantSpeed = PLAYER.jog * 0.8;
      }
    }
  }
}

/**
 * The hero autopilot: drives the controlled player for screenshots and demo
 * mode. Dribbles at goal, passes when a defender closes in, charges a shot in
 * range and strikes at the far corner. Returns the same input snapshot shape
 * the world expects from a human.
 */
export function createHero() {
  let chargeTime = 0;
  let passCooldown = 0;
  return function heroInput(state) {
    const snap = {
      mx: 0, my: 0, sprint: false, pass: false,
      shootHeld: false, shootReleased: false,
      aimX: PITCH.x + PITCH.w, aimY: PITCH.y + PITCH.h / 2,
    };
    const c = state.players[state.controlled];
    if (!c || state.phase !== 'play') return snap;
    const goal = attackGoal(c.team);
    passCooldown = Math.max(0, passCooldown - 1 / 60);

    const moveToward = (x, y, sprint) => {
      const dx = x - c.x;
      const dy = y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      snap.mx = dx / len;
      snap.my = dy / len;
      snap.sprint = !!sprint;
    };

    if (state.possession === state.controlled) {
      const dGoal = Math.hypot(goal.x - c.x, goal.y - c.y);
      const press = nearestOpponent(state, c);
      if (dGoal < 220) {
        chargeTime += 1 / 60;
        snap.shootHeld = true;
        snap.aimX = goal.x;
        // Shoot across the keeper: approach on one side, finish at the far corner.
        snap.aimY = goal.y + (c.y < goal.y ? 34 : -34);
        moveToward(goal.x, goal.y + (c.y < goal.y ? -30 : 30), false);
        if (chargeTime > 0.6) {
          snap.shootReleased = true;
          snap.shootHeld = false;
          chargeTime = 0;
        }
      } else if (press.d < 48 && passCooldown <= 0) {
        const mate = choosePassTarget(state, c, goal.x, goal.y);
        if (mate) {
          snap.pass = true;
          snap.aimX = mate.x;
          snap.aimY = mate.y;
          passCooldown = 1.4;
        }
        moveToward(goal.x, c.y, true);
      } else {
        chargeTime = 0;
        // Weave toward goal, away from the nearest defender.
        let ty = goal.y;
        if (press.d < 80) ty = c.y + (c.y > press.player.y ? 70 : -70);
        moveToward(goal.x, clamp(ty, PITCH.y + 40, PITCH.y + PITCH.h - 40), press.d > 120);
      }
    } else {
      chargeTime = 0;
      moveToward(state.ball.x, state.ball.y, true);
    }
    return snap;
  };
}
