// All canvas drawing: stands and crowd, the marked pitch, kits, ball, HUD,
// banners and the title / pause / full-time screens. The renderer never changes
// the world — it only paints what is there.
import { FONT, GOAL, GOAL_Y0, GOAL_Y1, HUD_H, PALETTE, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(state) {
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, HUD_H, VIEW.width, PITCH.y - HUD_H - 4);
    ctx.fillRect(0, PITCH.y + PITCH.h + 4, VIEW.width, VIEW.height - PITCH.y - PITCH.h - 4);
    ctx.fillRect(0, PITCH.y, PITCH.x - 4, PITCH.h);
    ctx.fillRect(PITCH.x + PITCH.w + 4, PITCH.y, VIEW.width - PITCH.x - PITCH.w - 4, PITCH.h);
    // The crowd: dots that jump when a goal goes in.
    for (const d of state.crowd) {
      const jump = state.crowdEnergy * Math.abs(Math.sin(state.time * 9 + d.phase)) * 7;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const { x, y, w, h } = PITCH;
    // Mowing stripes.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(x + (w / 10) * i, y, w / 10 + 1, h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas and corner arcs, both ends.
    for (const dir of [1, -1]) {
      const gx = dir === 1 ? x : x + w;
      const s = dir;
      ctx.strokeRect(Math.min(gx, gx - s * 150), y + h / 2 - 150, 150, 300);
      ctx.strokeRect(Math.min(gx, gx - s * 68), y + h / 2 - 92, 68, 184);
      ctx.beginPath();
      ctx.arc(gx - s * 108, y + h / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx, y, 14, dir === 1 ? 0 : Math.PI / 2, dir === 1 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, y + h, 14, dir === 1 ? -Math.PI / 2 : Math.PI, dir === 1 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Goals: white frames and net mesh outside the lines.
    for (const dir of [1, -1]) {
      const gx = dir === 1 ? x + w : x;
      const nx = dir === 1 ? gx : gx - GOAL.depth;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(nx, GOAL_Y0, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(nx + (GOAL.depth / 4) * i, GOAL_Y0);
        ctx.lineTo(nx + (GOAL.depth / 4) * i, GOAL_Y1);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(nx, GOAL_Y0 + (GOAL.mouth / 6) * i);
        ctx.lineTo(nx + GOAL.depth, GOAL_Y0 + (GOAL.mouth / 6) * i);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_Y0);
      ctx.lineTo(nx + (dir === 1 ? GOAL.depth : 0), GOAL_Y0);
      ctx.moveTo(gx, GOAL_Y1);
      ctx.lineTo(nx + (dir === 1 ? GOAL.depth : 0), GOAL_Y1);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 3, GOAL_Y0 - 3, 6, 6);
      ctx.fillRect(gx - 3, GOAL_Y1 - 3, 6, 6);
    }
  }

  function drawBall(state) {
    const b = state.ball;
    // Shadow stays on the grass; the ball rises above it when shot.
    const lift = b.z * 0.35;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 5, 9 + b.z * 0.008, 4 + b.z * 0.004, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pass trail: fading dots behind a moving ball.
    for (let i = 0; i < b.trail.length; i += 1) {
      const t = b.trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.1 + (i / b.trail.length) * 0.35})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3 + (i / b.trail.length) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const r = 8 + b.z * 0.02;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(b.x - 2, b.y - lift - 2, 2, 0, Math.PI * 2);
    ctx.arc(b.x + 3, b.y - lift + 2, 1.6, 0, Math.PI * 2);
    ctx.arc(b.x + 1, b.y - lift - 4, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(state, p, index) {
    const team = TEAMS[p.team];
    const isControlled = index === state.controlled;
    const isCarrier = index === state.possession;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.7, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player: ring + arrow so the eye finds them instantly.
    if (isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(state.time * 5) * 2;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16 + bob);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 26 + bob);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 26 + bob);
      ctx.closePath();
      ctx.fill();
    }
    // Kit: circle with a stripe — red/white verticals at home, teal/white at away.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = team.kit;
    ctx.fillRect(p.x - PLAYER.radius, p.y - PLAYER.radius, PLAYER.radius * 2, PLAYER.radius * 2);
    ctx.fillStyle = team.stripe;
    if (p.team === 'home') {
      ctx.fillRect(p.x - 3, p.y - PLAYER.radius, 6, PLAYER.radius * 2);
    } else {
      ctx.fillRect(p.x - PLAYER.radius, p.y - 3, PLAYER.radius * 2, 6);
    }
    ctx.restore();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.stroke();
    // Goalkeepers wear gold so they read at a glance.
    if (p.role === 'GK') {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', p.x, p.y + 0.5);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String((index % 5) + 2), p.x, p.y + 0.5);
    }
    // Stamina bar under the controlled player; shot-charge bar above them.
    if (isControlled) {
      const w = 40;
      const frac = p.stamina / 100;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, w, 5);
      ctx.fillStyle = frac > 0.5 ? '#58d68d' : frac > 0.3 ? '#f2c94c' : '#e5534b';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, w * frac, 5);
    }
    if (isCarrier && isControlled && state.charge > 0.02) {
      const w = 46;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 34, w, 6);
      ctx.fillStyle = state.charge > 0.75 ? '#e5534b' : PALETTE.gold;
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 34, w * state.charge, 6);
    }
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.color;
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD(state, extra) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, VIEW.width, HUD_H);
    ctx.fillStyle = PALETTE.hudEdge;
    ctx.fillRect(0, HUD_H - 2, VIEW.width, 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUNDAY LEAGUE', 24, HUD_H / 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('5-a-side  ·  2:00 match', 24, HUD_H / 2 + 20);

    // Scoreboard, centred.
    const cx = VIEW.width / 2;
    ctx.fillStyle = '#1c2836';
    rr(cx - 250, 8, 500, HUD_H - 16, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('EMBER FC', cx - 168, HUD_H / 2 - 2);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('HARBOUR UTD', cx + 168, HUD_H / 2 - 2);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, cx, HUD_H / 2 - 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(fmtClock(state.clock), cx, HUD_H / 2 + 22);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    const half = state.phase === PHASE_FULLTIME ? 'FULL TIME' : 'ONE HALF ONLY';
    ctx.textAlign = 'right';
    ctx.fillText(half, VIEW.width - 24, HUD_H / 2 - 8);
    ctx.fillText(extra.muted ? 'M — sound off' : 'M — sound on', VIEW.width - 24, HUD_H / 2 + 12);

    // Controls hint, bottom-left over the stands.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / arrows move   ·   Space / click pass   ·   Shift / right-click shoot (hold to charge)   ·   S sprint   ·   P pause', 24, VIEW.height - 12);
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.scorer];
    const pop = state.phaseT < 0.25 ? state.phaseT / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pop * 1.4);
    ctx.translate(VIEW.width / 2, 300);
    ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
    ctx.fillStyle = 'rgba(10,16,12,0.72)';
    rr(-260, -58, 520, 116, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('GOAL!', 0, -6);
    ctx.fillStyle = team.kit;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`${team.name} scores  —  ${state.score.home} : ${state.score.away}`, 0, 36);
    ctx.restore();
  }

  function drawTitleBanner() {
    // Sits high on the pitch so the kickoff formation and the ball stay visible.
    ctx.save();
    ctx.fillStyle = 'rgba(10,16,12,0.78)';
    rr(VIEW.width / 2 - 300, 116, 600, 104, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('SUNDAY LEAGUE', VIEW.width / 2, 164);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('Ember FC  vs  Harbour Utd  —  5-a-side, 2:00', VIEW.width / 2, 198);
    ctx.restore();
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(8,12,9,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('SUNDAY LEAGUE', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `26px ${FONT}`;
    ctx.fillText('5-a-side street football — Ember FC vs Harbour Utd', VIEW.width / 2, 262);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('WASD / arrows — move     Space / click — pass     Shift / right-click — shoot (hold to charge)', VIEW.width / 2, 340);
    ctx.fillText('S while moving — sprint (drains stamina)     M — mute     P — pause', VIEW.width / 2, 372);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const pulse = 0.65 + Math.sin(state.time * 4) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press Enter or click to kick off', VIEW.width / 2, 450);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Two minutes, one half, no extra time. Win it before the whistle.', VIEW.width / 2, 500);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,9,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 34);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(8,12,9,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    ctx.fillStyle = '#141d28';
    rr(cx - 330, 130, 660, 430, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('FULL TIME', cx, 196);
    const home = state.score.home;
    const away = state.score.away;
    const result = home > away ? 'Ember FC win the street!' : away > home ? 'Harbour Utd take it.' : 'Honours even — a proper Sunday draw.';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`Ember FC  ${home}  -  ${away}  Harbour Utd`, cx, 262);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `22px ${FONT}`;
    ctx.fillText(result, cx, 306);
    // Stats table.
    ctx.font = `19px ${FONT}`;
    ctx.textAlign = 'left';
    const rows = [
      ['Goals', state.stats.home.goals, state.stats.away.goals],
      ['Shots', state.stats.home.shots, state.stats.away.shots],
      ['Passes', state.stats.home.passes, state.stats.away.passes],
    ];
    let y = 350;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('STAT', cx - 220, y);
    ctx.fillText('EMBER', cx - 40, y);
    ctx.fillText('HARBOUR', cx + 110, y);
    y += 30;
    ctx.fillStyle = PALETTE.text;
    for (const [label, h, a] of rows) {
      ctx.fillText(label, cx - 220, y);
      ctx.fillText(String(h), cx - 40, y);
      ctx.fillText(String(a), cx + 110, y);
      y += 30;
    }
    ctx.textAlign = 'center';
    const pulse = 0.65 + Math.sin(state.time * 4) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press R to play again', cx, 520);
    ctx.globalAlpha = 1;
  }

  function draw(state, screen, extra = {}) {
    ctx.save();
    if (state.shake > 0.2) {
      ctx.translate(Math.sin(state.time * 47) * state.shake * 0.6, Math.cos(state.time * 39) * state.shake * 0.6);
    }
    drawStands(state);
    drawPitch();
    for (let i = 0; i < state.players.length; i += 1) drawPlayer(state, state.players[i], i);
    drawBall(state);
    drawConfetti(state);
    drawHUD(state, extra);
    if (state.phase === PHASE_GOAL && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) drawGoalBanner(state);
    if (extra.shot === 'kickoff') drawTitleBanner();
    ctx.restore();
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawFullTime(state);
  }

  return { draw };
}
