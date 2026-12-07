// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full time; a goal is a celebration inside play, not a screen of its own.
//
// ?seed=N fixes the random pattern. ?shot=kickoff|attack|goal|fulltime (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot. ?autopilot=1 lets the hero drive
// the controlled player (demo mode). ?clock=N starts the clock at N seconds,
// for testing the final whistle. window.SUNDAY exposes the world for playtests.
import { MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createHero } from './tactics.js';
import { cheer, kickSound, setMuted, whistle } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const clockParam = Number.parseInt(params.get('clock') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
window.SUNDAY = { world, get state() { return world.state; } };

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { shot: scene.shot, best: scene.best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const hero = createHero();
  window.SUNDAY.hero = hero;
  const autopilot = params.get('autopilot') === '1';
  let screen = SCREEN_TITLE;
  let muted = params.get('mute') === '1';
  setMuted(muted);
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function applyClockParam() {
    if (Number.isInteger(clockParam) && clockParam > 0) {
      world.state.clock = Math.min(clockParam, MATCH_SECONDS);
    }
  }

  function startGame() {
    world.reset();
    applyClockParam();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Ember FC versus Harbour Utd, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const s = world.state.score;
    const result = s.home > s.away ? 'Ember FC win' : s.away > s.home ? 'Harbour Utd win' : 'a draw';
    announce(`Full time. Ember FC ${s.home}, Harbour Utd ${s.away} — ${result}. Press R to play again.`);
  }

  /** One input snapshot per frame, reused by every fixed sub-step in it. */
  function snapshot() {
    const d = input.direction();
    const aim = input.aim();
    return {
      mx: d.x, my: d.y, sprint: input.sprint(),
      pass: input.takePass(), shootHeld: input.shootHeld(),
      shootReleased: input.takeShootRelease(), aimX: aim.x, aimY: aim.y,
    };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      setMuted(muted);
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function stepWorld(snap) {
    const events = world.step(STEP, snap, false);
    if (events & EVENT_KICK) kickSound();
    if (events & EVENT_GOAL) {
      cheer();
      whistle('short');
      const s = world.state.score;
      announce(`Goal! Ember FC ${s.home}, Harbour Utd ${s.away}.`);
    }
    if (events & EVENT_FULLTIME) {
      whistle('fulltime');
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // Attract mode: the two teams knock it about behind the title.
      while (accumulator >= STEP) {
        world.step(STEP, null, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      const snap = autopilot ? hero(world.state) : snapshot();
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepWorld(snap);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { shot: null, best: 0, muted });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  applyClockParam();
  announce('Sunday League. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
