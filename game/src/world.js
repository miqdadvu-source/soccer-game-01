// Match state: teams, players, ball, clock, score, stamina, celebrations.
// One step advances the whole match by dt. The world owns the rules; the
// renderer only paints what is here, and tactics only suggests where to run.
import {
  BALL, CROWD_COLOURS, FORMATION, GOAL, GOAL_Y0, GOAL_Y1, KICK, MATCH_SECONDS,
  PITCH, PLAYER, STAMINA, STEP, TEAMS, VIEW,
} from './config.js';
import { OUT_BEHIND, OUT_GOAL_AWAY, OUT_GOAL_HOME, OUT_SIDELINE, clampToPitch, stepBall } from './physics.js';
import { attackGoal, choosePassTarget, ownGoal, shootTarget, updateAI } from './tactics.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const GOAL_CELEBRATION = 2.6;
const CONTROL_RESCAN = 0.25;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** Crowd dots in the stands around the pitch, fixed at world creation. */
function makeCrowd(rng) {
  const dots = [];
  const strips = [
    { x0: PITCH.x, x1: PITCH.x + PITCH.w, y0: 72, y1: 96 },
    { x0: PITCH.x, x1: PITCH.x + PITCH.w, y0: PITCH.y + PITCH.h + 6, y1: PITCH.y + PITCH.h + 40 },
    { x0: 8, x1: PITCH.x - 14, y0: PITCH.y, y1: PITCH.y + PITCH.h },
    { x0: PITCH.x + PITCH.w + 14, x1: VIEW.width - 8, y0: PITCH.y, y1: PITCH.y + PITCH.h },
  ];
  for (const s of strips) {
    const cols = Math.floor((s.x1 - s.x0) / 11);
    const rows = Math.floor((s.y1 - s.y0) / 11);
    for (let cx = 0; cx < cols; cx += 1) {
      for (let cy = 0; cy < rows; cy += 1) {
        if (rng.next() < 0.18) continue; // gaps keep the stands from looking solid
        dots.push({
          x: s.x0 + cx * 11 + rng.range(0, 7),
          y: s.y0 + cy * 11 + rng.range(0, 7),
          color: rng.pick(CROWD_COLOURS),
          phase: rng.range(0, Math.PI * 2),
        });
      }
    }
  }
  return dots;
}

function makePlayers(team) {
  const dir = TEAMS[team].attacks;
  return FORMATION.map((slot) => {
    const fx = dir === 1
      ? PITCH.x + slot.x * PITCH.w
      : PITCH.x + (1 - slot.x) * PITCH.w;
    const fy = PITCH.y + slot.y * PITCH.h;
    return {
      team, role: slot.role, x: fx, y: fy, baseX: fx, baseY: fy,
      vx: 0, vy: 0, faceX: dir, faceY: 0,
      tx: fx, ty: fy, wantSpeed: 0, sprinting: false, diving: false,
      stamina: STAMINA.max, stealT: 0, gkHoldT: 0, intent: null,
      shootAimY: 0, shootPower: 0, passAimX: 0, passAimY: 0,
    };
  });
}

export function createWorld(rng) {
  const world = {
    rng,
    state: null,
  };

  function freshState() {
    return {
      rng,
      time: 0,
      clock: MATCH_SECONDS,
      score: { home: 0, away: 0 },
      stats: {
        home: { shots: 0, passes: 0, goals: 0 },
        away: { shots: 0, passes: 0, goals: 0 },
      },
      players: [...makePlayers('home'), ...makePlayers('away')],
      ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, trail: [] },
      possession: -1,
      lastTouch: 'home',
      phase: PHASE_PLAY,
      phaseT: 0,
      kickoffTeam: 'home',
      controlled: 4, // home FW starts on the ball
      charge: 0,
      controlTimer: 0,
      passLockout: 0,
      stealCooldown: 0,
      scorer: null,
      crowd: makeCrowd(rng),
      crowdEnergy: 0,
      confetti: [],
      shake: 0,
      gkHoldT: 0,
    };
  }

  function resetPositions(state, kickoffTeam) {
    const home = makePlayers('home');
    const away = makePlayers('away');
    for (let i = 0; i < 5; i += 1) {
      Object.assign(state.players[i], home[i], { vx: 0, vy: 0, stealT: 0, intent: null });
      Object.assign(state.players[5 + i], away[i], { vx: 0, vy: 0, stealT: 0, intent: null });
    }
    // The two midfielders flank the spot at kickoff so the ball reads at a glance.
    for (const p of state.players) {
      if (p.role === 'MF') {
        p.x += p.team === 'home' ? -30 : 30;
        p.baseX = p.x;
      }
    }
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = PITCH.y + PITCH.h / 2;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.trail.length = 0;
    state.possession = kickoffTeam === 'home' ? 4 : 9; // the FW takes the kickoff
    state.lastTouch = kickoffTeam;
    state.charge = 0;
    state.passLockout = 0;
    state.stealCooldown = 0;
    state.gkHoldT = 0;
    state.controlled = kickoffTeam === 'home' ? 4 : 0;
    state.controlTimer = 0;
  }

  function reset() {
    world.state = freshState();
    resetPositions(world.state, 'home');
  }

  function burstConfetti(state, x, y) {
    for (let i = 0; i < 110; i += 1) {
      state.confetti.push({
        x: x + world.rng.range(-30, 30),
        y: y + world.rng.range(-40, 40),
        vx: world.rng.range(-160, 160),
        vy: world.rng.range(-260, -40),
        color: world.rng.pick(['#f2c94c', '#d23b3b', '#0f8a8a', '#f5f0e6', '#7fb3d5']),
        rot: world.rng.range(0, Math.PI * 2),
        vr: world.rng.range(-9, 9),
        life: world.rng.range(1.4, 2.6),
      });
    }
  }

  function doPass(state, carrier, aimX, aimY) {
    const mate = choosePassTarget(state, carrier, aimX, aimY);
    if (!mate) return false;
    const lead = 0.22;
    const tx = mate.x + mate.vx * lead;
    const ty = mate.y + mate.vy * lead;
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    // Tired legs pass worse: the ball strays off the intended line.
    const err = carrier.stamina < STAMINA.tiredAt ? world.rng.range(-0.14, 0.14) : world.rng.range(-0.04, 0.04);
    const ang = Math.atan2(dy, dx) + err;
    const speed = Math.min(KICK.passMax, KICK.passBase + d * KICK.passPerDist);
    state.ball.vx = Math.cos(ang) * speed;
    state.ball.vy = Math.sin(ang) * speed;
    state.ball.vz = 0;
    state.ball.trail.length = 0;
    state.possession = -1;
    state.lastTouch = carrier.team;
    state.passLockout = 0.3;
    state.stats[carrier.team].passes += 1;
    return true;
  }

  function doShoot(state, carrier, aimY, power) {
    const target = shootTarget(state, carrier, aimY);
    const dx = target.x - state.ball.x;
    const dy = target.y - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const err = world.rng.range(-0.07, 0.07) * (1.6 - power);
    const ang = Math.atan2(dy, dx) + err;
    const speed = KICK.shootBase + KICK.shootCharge * power;
    state.ball.vx = Math.cos(ang) * speed;
    state.ball.vy = Math.sin(ang) * speed;
    state.ball.vz = KICK.shootRise * (0.4 + power * 0.8);
    state.ball.trail.length = 0;
    state.possession = -1;
    state.lastTouch = carrier.team;
    state.passLockout = 0.25;
    state.stats[carrier.team].shots += 1;
    return true;
  }

  function startGoal(state, scoringTeam) {
    state.score[scoringTeam] += 1;
    state.stats[scoringTeam].goals += 1;
    state.phase = PHASE_GOAL;
    state.phaseT = 0;
    state.scorer = scoringTeam;
    state.crowdEnergy = 1;
    state.shake = 9;
    const gx = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    burstConfetti(state, gx, PITCH.y + PITCH.h / 2);
  }

  function restartAfterOut(state, out, side) {
    // side: 'left' | 'right' — which goal line the ball went behind.
    if (out === OUT_SIDELINE) {
      const team = state.lastTouch === 'home' ? 'away' : 'home';
      state.ball.x = clamp(state.ball.x, PITCH.x + 20, PITCH.x + PITCH.w - 20);
      state.ball.y = state.ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 16 : PITCH.y + PITCH.h - 16;
    } else {
      // Behind the goal: goal kick if the attackers touched it last, corner if not.
      const defending = side === 'left' ? 'home' : 'away';
      const attacking = side === 'left' ? 'away' : 'home';
      const goalX = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
      if (state.lastTouch === attacking) {
        const gk = state.players.find((p) => p.team === defending && p.role === 'GK');
        state.ball.x = goalX + (side === 'left' ? 70 : -70);
        state.ball.y = PITCH.y + PITCH.h / 2;
        state.possession = state.players.indexOf(gk);
        state.lastTouch = defending;
        state.ball.vx = 0;
        state.ball.vy = 0;
        state.ball.vz = 0;
        return;
      }
      state.ball.x = goalX + (side === 'left' ? -14 : 14);
      state.ball.y = state.ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
    }
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.trail.length = 0;
    state.possession = -1;
  }

  function rescanControl(state) {
    const ball = state.ball;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < 5; i += 1) {
      const p = state.players[i];
      if (p.role === 'GK') continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) state.controlled = best;
  }

  /** Advance the match by dt seconds. `snap` is the human input (or null in attract mode). */
  function step(dt, snap, attract) {
    const state = world.state;
    state.time += dt;
    state.crowdEnergy = Math.max(0, state.crowdEnergy - dt * 0.45);
    state.shake = Math.max(0, state.shake - dt * 14);
    state.passLockout = Math.max(0, state.passLockout - dt);
    state.stealCooldown = Math.max(0, state.stealCooldown - dt);

    // Confetti falls and fades wherever the match is.
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      const c = state.confetti[i];
      c.life -= dt;
      c.vy += 420 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.life <= 0 || c.y > PITCH.y + PITCH.h + 60) state.confetti.splice(i, 1);
    }

    if (state.phase === PHASE_FULLTIME) return 0;

    if (state.phase === PHASE_GOAL) {
      state.phaseT += dt;
      // The scorer's team runs toward the corner in celebration; everyone else walks back.
      for (const p of state.players) {
        const celebrating = p.team === state.scorer;
        p.tx = celebrating ? state.ball.x + world.rng.range(-40, 40) : p.baseX;
        p.ty = celebrating ? state.ball.y + world.rng.range(-60, 60) : p.baseY;
        p.wantSpeed = celebrating ? PLAYER.jog : PLAYER.jog * 0.6;
      }
      movePlayers(state, dt);
      if (state.phaseT >= GOAL_CELEBRATION) {
        state.phase = PHASE_PLAY;
        state.phaseT = 0;
        resetPositions(state, state.scorer === 'home' ? 'away' : 'home');
      }
      return 0;
    }

    // PHASE_PLAY
    let events = 0;

    // Attract mode (title screen): the teams hold their shape around the ball
    // on the spot — no clock, no goals, just a living pitch behind the title.
    if (attract) {
      for (const p of state.players) {
        p.tx = p.baseX;
        p.ty = p.baseY;
        p.wantSpeed = PLAYER.jog * 0.5;
        p.sprinting = false;
      }
      state.ball.x = PITCH.x + PITCH.w / 2;
      state.ball.y = PITCH.y + PITCH.h / 2;
      state.ball.z = 0;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
      state.ball.trail.length = 0;
      movePlayers(state, dt);
      return 0;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      state.phaseT = 0;
      state.crowdEnergy = 0.7;
      state.possession = -1;
      return EVENT_FULLTIME;
    }

    state.controlTimer -= dt;
    if (state.controlTimer <= 0 && !attract) {
      rescanControl(state);
      state.controlTimer = CONTROL_RESCAN;
    }
    const controlledIdx = attract ? -1 : state.controlled;
    updateAI(state, dt, controlledIdx);

    const carrier = state.possession >= 0 ? state.players[state.possession] : null;

    // --- Human input on the controlled player ---
    if (snap && state.possession === controlledIdx && carrier) {
      if (snap.shootHeld) state.charge = Math.min(1, state.charge + dt / KICK.chargeTime);
      if (snap.pass) {
        if (doPass(state, carrier, snap.aimX, snap.aimY)) events |= EVENT_KICK;
        state.charge = 0;
      } else if (snap.shootReleased && state.charge > 0.05) {
        if (doShoot(state, carrier, snap.aimY, state.charge)) events |= EVENT_KICK;
        state.charge = 0;
      } else if (!snap.shootHeld) {
        state.charge = Math.max(0, state.charge - dt * 2);
      }
    } else if (snap && snap.shootHeld && state.possession !== controlledIdx) {
      state.charge = 0;
    }

    // --- AI carrier decisions (shoot / pass intents set by tactics) ---
    if (carrier && controlledIdx !== state.possession) {
      if (carrier.intent === 'shoot') {
        if (doShoot(state, carrier, carrier.shootAimY, carrier.shootPower)) events |= EVENT_KICK;
      } else if (carrier.intent === 'pass') {
        if (doPass(state, carrier, carrier.passAimX, carrier.passAimY)) events |= EVENT_KICK;
      }
    }

    // --- Controlled player movement ---
    if (snap && controlledIdx >= 0) {
      const p = state.players[controlledIdx];
      const sprinting = snap.sprint && (snap.mx !== 0 || snap.my !== 0);
      const tired = p.stamina < STAMINA.tiredAt;
      let speed = sprinting ? PLAYER.sprint : PLAYER.jog;
      if (state.possession === controlledIdx) speed *= PLAYER.carrierFactor;
      if (tired) speed *= PLAYER.tiredFactor;
      p.tx = p.x + snap.mx * 40;
      p.ty = p.y + snap.my * 40;
      p.wantSpeed = Math.hypot(snap.mx, snap.my) > 0 ? speed : 0;
      p.sprinting = sprinting;
    }

    // --- Stamina ---
    for (const p of state.players) {
      if (p.sprinting && p.wantSpeed > 0) p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
      else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
    }

    movePlayers(state, dt);

    // --- Ball ---
    if (state.possession >= 0) {
      const c = state.players[state.possession];
      state.ball.x = c.x + c.faceX * (PLAYER.radius + 6);
      state.ball.y = c.y + c.faceY * (PLAYER.radius + 6);
      state.ball.z = 0;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
      // Goalkeeper claims it, then punts upfield after a beat.
      if (c.role === 'GK') {
        state.gkHoldT += dt;
        if (state.gkHoldT > 0.8) {
          state.gkHoldT = 0;
          const goal = attackGoal(c.team);
          const mate = state.players
            .filter((q) => q.team === c.team && q.role !== 'GK')
            .sort((a, b) => b.x * goal.dir - a.x * goal.dir)[0];
          const tx = mate ? mate.x : PITCH.x + PITCH.w / 2;
          const ty = mate ? mate.y : PITCH.y + PITCH.h / 2;
          const dx = tx - state.ball.x;
          const dy = ty - state.ball.y;
          const d = Math.hypot(dx, dy) || 1;
          state.ball.vx = (dx / d) * KICK.gkPunt;
          state.ball.vy = (dy / d) * KICK.gkPunt;
          state.ball.vz = 190;
          state.possession = -1;
          state.lastTouch = c.team;
          state.passLockout = 0.3;
        }
      } else {
        state.gkHoldT = 0;
      }
    } else {
      state.gkHoldT = 0;
      const out = stepBall(state.ball, dt);
      if (out === OUT_GOAL_HOME) {
        startGoal(state, 'home');
        return events | EVENT_GOAL;
      }
      if (out === OUT_GOAL_AWAY) {
        startGoal(state, 'away');
        return events | EVENT_GOAL;
      }
      if (out === OUT_SIDELINE) restartAfterOut(state, out, null);
      if (out === OUT_BEHIND) restartAfterOut(state, out, state.ball.x < PITCH.x + PITCH.w / 2 ? 'left' : 'right');
      // Trail: the pass you can see.
      if (Math.hypot(state.ball.vx, state.ball.vy) > 140) {
        state.ball.trail.push({ x: state.ball.x, y: state.ball.y });
        if (state.ball.trail.length > 12) state.ball.trail.shift();
      } else if (state.ball.trail.length > 0) {
        state.ball.trail.shift();
      }
    }

    // --- Goalkeeper saves: a fast ball within reach is parried back out ---
    if (state.possession === -1 && state.ball.z < 24) {
      for (const gkIdx of [0, 5]) {
        const gk = state.players[gkIdx];
        const atHomeGoal = gk.team === 'home';
        const movingAtGoal = atHomeGoal ? state.ball.vx < -200 : state.ball.vx > 200;
        if (!movingAtGoal) continue;
        const d = Math.hypot(gk.x - state.ball.x, gk.y - state.ball.y);
        if (d < PLAYER.saveRadius) {
          const dir = atHomeGoal ? 1 : -1;
          state.ball.vx = dir * (260 + world.rng.range(0, 120));
          state.ball.vy = world.rng.range(-260, 260);
          state.ball.vz = 60;
          state.ball.x = gk.x + dir * 24;
          state.ball.trail.length = 0;
          state.lastTouch = gk.team;
          state.passLockout = 0.2;
          events |= EVENT_KICK;
          break;
        }
      }
    }

    // --- Trapping a loose ball ---
    if (state.possession === -1 && state.passLockout <= 0 && state.ball.z < 14
      && Math.hypot(state.ball.vx, state.ball.vy) < 340) {
      let best = null;
      let bestD = Infinity;
      for (let i = 0; i < state.players.length; i += 1) {
        const p = state.players[i];
        const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
        if (d < PLAYER.trapRadius && d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best !== null) {
        state.possession = best;
        state.lastTouch = state.players[best].team;
        state.ball.trail.length = 0;
        if (state.players[best].team === 'home') {
          state.controlled = best;
          state.controlTimer = CONTROL_RESCAN;
        }
      }
    }

    // --- Tackles: a defender glued to the carrier wins it back ---
    if (state.possession >= 0 && state.stealCooldown <= 0) {
      const c = state.players[state.possession];
      for (const p of state.players) {
        if (p.team === c.team) continue;
        const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
        if (d < PLAYER.tackleRadius && state.ball.z < 10) {
          p.stealT += dt;
          if (p.stealT >= PLAYER.tackleTime) {
            p.stealT = 0;
            state.possession = state.players.indexOf(p);
            state.lastTouch = p.team;
            state.stealCooldown = 0.5;
            if (p.team === 'home') {
              state.controlled = state.players.indexOf(p);
              state.controlTimer = CONTROL_RESCAN;
            }
            break;
          }
        } else {
          p.stealT = Math.max(0, p.stealT - dt * 2);
        }
      }
    }

    return events;
  }

  /** Accelerate every player toward its target, then clamp to the pitch. */
  function movePlayers(state, dt) {
    for (const p of state.players) {
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      let wantX = 0;
      let wantY = 0;
      if (d > 2 && p.wantSpeed > 0) {
        wantX = (dx / d) * p.wantSpeed;
        wantY = (dy / d) * p.wantSpeed;
      }
      // A diving keeper explodes off his line; everyone else accelerates normally.
      const accel = p.diving ? PLAYER.diveAccel : PLAYER.accel;
      const ax = clamp(wantX - p.vx, -accel * dt, accel * dt);
      const ay = clamp(wantY - p.vy, -accel * dt, accel * dt);
      p.vx += ax;
      p.vy += ay;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (Math.hypot(p.vx, p.vy) > 12) {
        const len = Math.hypot(p.vx, p.vy);
        p.faceX = p.vx / len;
        p.faceY = p.vy / len;
      }
      clampToPitch(p, p.role === 'GK' ? 4 : 14);
    }
  }

  reset();
  return {
    get state() { return world.state; },
    reset, step, resetPositions,
  };
}

export { STEP };
