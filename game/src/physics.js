// Ball movement: friction, height (shots rise), pitch bounds, goal mouths and
// the goal line. Out-of-bounds restarts are a quick kick-in from the spot —
// Sunday League has no time for a full throw-in ceremony.
import { BALL, GOAL, GOAL_Y0, GOAL_Y1, PITCH } from './config.js';

export const OUT_NONE = 0;
export const OUT_GOAL_HOME = 1; // ball crossed the away goal line: Ember scores
export const OUT_GOAL_AWAY = 2; // ball crossed the home goal line: Harbour scores
export const OUT_SIDELINE = 3;
export const OUT_BEHIND = 4;

/**
 * Advance the ball one step. Returns OUT_* and, for a goal, which side scored.
 * The ball only counts as a goal while it is low (z < 34): a shot that rises
 * over the bar sails behind instead.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      // A bouncing ball loses some pace on landing.
      ball.vx *= 0.82;
      ball.vy *= 0.82;
    }
  }
  const damp = Math.exp(-(ball.z > 0 ? BALL.airFriction : BALL.friction) * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const inMouth = ball.y > GOAL_Y0 + GOAL.post && ball.y < GOAL_Y1 - GOAL.post;
  // Goal lines (left = home goal, right = away goal).
  if (ball.x < PITCH.x - BALL.radius) {
    if (inMouth && ball.z < 34) return OUT_GOAL_AWAY;
    if (inMouth) return OUT_BEHIND; // over the bar, behind the home goal
    ball.x = PITCH.x - BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
    return OUT_NONE;
  }
  if (ball.x > PITCH.x + PITCH.w + BALL.radius) {
    if (inMouth && ball.z < 34) return OUT_GOAL_HOME;
    if (inMouth) return OUT_BEHIND;
    ball.x = PITCH.x + PITCH.w + BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    return OUT_NONE;
  }
  if (ball.y < PITCH.y - BALL.radius || ball.y > PITCH.y + PITCH.h + BALL.radius) {
    return OUT_SIDELINE;
  }
  return OUT_NONE;
}

/** Keep a player inside the pitch (goalkeepers may step a little behind the line). */
export function clampToPitch(p, margin) {
  p.x = Math.min(PITCH.x + PITCH.w - margin, Math.max(PITCH.x + margin, p.x));
  p.y = Math.min(PITCH.y + PITCH.h - margin, Math.max(PITCH.y + margin, p.y));
}
