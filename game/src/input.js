// Keyboard + mouse. Movement is WASD or arrows; Space / left-click passes,
// Shift (hold) / right-click charges a shot and releasing strikes it, S while
// moving sprints. Edges are consumed once, so a held key never double-fires.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

/** Canvas coordinates of a pointer event, in the 1280x720 logical space. */
function toLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW.width,
    y: ((clientY - rect.top) / rect.height) * VIEW.height,
  };
}

export function createInput(canvas) {
  const keys = new Set();
  let mouseX = VIEW.width / 2;
  let mouseY = VIEW.height / 2;
  let passEdge = false;
  let shootReleasedEdge = false;
  let shootHeld = false;
  let actionEdges = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') {
      passEdge = true;
      event.preventDefault();
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') shootHeld = true;
    if (event.code === 'Enter' || event.code === 'Space') actionEdges |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actionEdges |= ACTION_PAUSE;
    if (event.code === 'KeyM') actionEdges |= ACTION_MUTE;
    if (event.code === 'KeyR') actionEdges |= ACTION_RESTART;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) {
        shootHeld = false;
        shootReleasedEdge = true;
      }
    }
  }

  function onMouseMove(event) {
    const p = toLogical(canvas, event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
  }

  function onMouseDown(event) {
    const p = toLogical(canvas, event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
    if (event.button === 0) {
      passEdge = true;
      actionEdges |= ACTION_CONFIRM;
    } else if (event.button === 2) {
      shootHeld = true;
    }
    event.preventDefault();
  }

  function onMouseUp(event) {
    if (event.button === 2 && shootHeld) {
      shootHeld = false;
      shootReleasedEdge = true;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Normalised movement vector from WASD / arrows. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    /** Sprint: hold S while moving in another direction (S alone is move-down). */
    sprint() {
      if (!keys.has('KeyS')) return false;
      return keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyD')
        || keys.has('ArrowUp') || keys.has('ArrowLeft') || keys.has('ArrowRight') || keys.has('ArrowDown');
    },
    aim() {
      return { x: mouseX, y: mouseY };
    },
    shootHeld() {
      return shootHeld;
    },
    /** True once when a charged shot is released. */
    takeShootRelease() {
      const edge = shootReleasedEdge;
      shootReleasedEdge = false;
      return edge;
    },
    /** True once when pass is pressed (Space or left-click). */
    takePass() {
      const edge = passEdge;
      passEdge = false;
      return edge;
    },
    /** Menu / pause / mute / restart edges, consumed once. */
    takeActions() {
      const edges = actionEdges;
      actionEdges = 0;
      return edges;
    },
  };
}
