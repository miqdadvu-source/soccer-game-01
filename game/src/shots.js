// The screenshot scenes behind ?shot=kickoff|attack|goal|fulltime. Each one plays
// the real rules forward from a fresh world, driven by the hero autopilot, so the
// frame is what a short game really looks like — and the same seed always gives
// the same frame.
import { MATCH_SECONDS, PITCH, STEP } from './config.js';
import { createHero } from './tactics.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Unknown names stage the kickoff.
 */
export function stageShot(name, world) {
  world.reset();
  const hero = createHero();

  if (name === 'attack') {
    // Play until the hero passes forward (after 8 s of match clock), then catch
    // the ball a few frames later, mid-flight with its trail still visible.
    for (let i = 0; i < 40 * 60; i += 1) {
      const before = world.state.possession;
      world.step(STEP, hero(world.state), false);
      const b = world.state.ball;
      const forwardPass = world.state.clock <= MATCH_SECONDS - 8 && before >= 0
        && world.state.possession === -1 && b.vx > 150 && b.x > PITCH.x + PITCH.w / 2;
      if (forwardPass) break;
    }
    for (let i = 0; i < 10; i += 1) world.step(STEP, hero(world.state), false);
    return { screen: SCREEN_PLAY, shot: 'attack', best: 0 };
  }

  if (name === 'goal') {
    // The hero drives at goal and shoots; retry a fresh kickoff (a different
    // lane each time, same seed sequence) until Ember scores, then freeze the
    // frame half a second into the celebration: banner, confetti, 1-0.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) world.reset();
      for (let i = 0; i < 45 * 60; i += 1) {
        const events = world.step(STEP, hero(world.state), false);
        if (events & EVENT_GOAL) {
          if (world.state.score.home > 0) {
            for (let j = 0; j < 30; j += 1) world.step(STEP, hero(world.state), false);
            return { screen: SCREEN_PLAY, shot: 'goal', best: 0 };
          }
          break; // Harbour scored instead: try again from kickoff
        }
        if (world.state.phase === PHASE_FULLTIME) break;
      }
    }
    return { screen: SCREEN_PLAY, shot: 'goal', best: 0 };
  }

  if (name === 'fulltime') {
    // A whole real match, hero-driven, then the full-time screen with its stats.
    // The budget is generous on purpose: goal celebrations freeze the clock,
    // so the step count runs well past 120 seconds of play.
    for (let i = 0; i < (MATCH_SECONDS + 240) * 60; i += 1) {
      const events = world.step(STEP, hero(world.state), false);
      if (events & EVENT_FULLTIME) break;
    }
    return { screen: SCREEN_OVER, shot: 'fulltime', best: 0 };
  }

  // kickoff (default): both teams in formation, ball on the spot.
  for (let i = 0; i < 30; i += 1) world.step(STEP, null, true);
  return { screen: SCREEN_PLAY, shot: 'kickoff', best: 0 };
}
