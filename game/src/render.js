// render.js — everything the player sees, drawn on one canvas.
// Layout (960 x 600): HUD bar at the top (score left, level centre, lives
// top-right), letters fall in 8 lanes, the tray sits at the bottom with the
// SUBMIT and CLEAR buttons. Overlays cover the how-to-play and game-over
// screens, so every screenshot reads at a glance.

import { LANES, TRAY_MAX, laneX, trayWord } from './engine.js';
import { LETTER_VALUES } from './words.js';

export const W = 960;
export const H = 600;
const FLOOR_Y = H - 118;

const COLORS = {
  bgTop: '#1b1b40',
  bgBottom: '#0e0e26',
  lane: 'rgba(255,255,255,0.045)',
  hud: '#ffffff',
  dim: '#aab0d6',
  accent: '#ffd166',
  green: '#7cfc9a',
  red: '#ff6b6b',
  tile: '#2e2e6b',
  tileEdge: '#4d4da8',
  tray: '#23234d',
  trayEdge: '#4d4da8',
  button: '#2f9e5f',
  buttonEdge: '#7cfc9a',
  clear: '#5a2e4d',
};

function tileColor(value) {
  if (value >= 8) return '#7a2e6d'; // J X Q Z — rare, worth grabbing
  if (value >= 4) return '#2e5a7a'; // F H V W Y K
  if (value >= 3) return '#2e6b4d'; // B C M P
  return COLORS.tile; // the common letters
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COLORS.bgTop);
  g.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // lane guides
  ctx.fillStyle = COLORS.lane;
  for (let i = 0; i < LANES; i++) {
    const x = laneX(i, W);
    ctx.fillRect(x - 34, 64, 68, FLOOR_Y - 64);
  }
  // the floor line letters must not cross
  ctx.strokeStyle = 'rgba(255,107,107,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(24, FLOOR_Y);
  ctx.lineTo(W - 24, FLOOR_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  // the floor rule lives under LIVES, top-right, so it never collides with
  // the tray label at the bottom
  ctx.fillStyle = 'rgba(255,107,107,0.8)';
  ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('a letter that lands here costs 1 life', W - 24, 78);
  ctx.textAlign = 'left';
}

function drawHud(ctx, game) {
  ctx.textBaseline = 'alphabetic';
  // score, top-left
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('SCORE', 24, 24);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(String(game.score), 24, 52);
  // level, top-centre
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('LEVEL', W / 2, 24);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(String(game.level), W / 2, 52);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`${game.wordsFound} words found`, W / 2, 70);
  // lives, top-right corner
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('LIVES', W - 24, 24);
  ctx.font = '28px "Trebuchet MS", Verdana, sans-serif';
  let hearts = '';
  for (let i = 0; i < 3; i++) hearts += i < game.lives ? '♥ ' : '♡ ';
  ctx.fillStyle = game.lives === 1 ? COLORS.red : '#ff5b7f';
  ctx.fillText(hearts.trim(), W - 24, 52);
  // combo, under the score
  if (game.combo > 1) {
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`COMBO x${game.combo}`, 24, 78);
  }
}

function drawLetterTile(ctx, letter) {
  const x = laneX(letter.lane, W);
  const y = letter.y;
  const size = 52;
  ctx.fillStyle = tileColor(letter.value);
  roundRect(ctx, x - size / 2, y - size / 2, size, size, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.tileEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter.ch, x, y + 1);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(letter.value), x + size / 2 - 6, y + size / 2 - 7);
  ctx.textBaseline = 'alphabetic';
}

export function submitButtonRect() {
  return { x: W - 268, y: H - 96, w: 120, h: 52 };
}
export function clearButtonRect() {
  return { x: W - 132, y: H - 96, w: 108, h: 52 };
}

function drawTray(ctx, game) {
  const trayY = H - 96;
  const slot = 52;
  const gap = 8;
  const totalW = TRAY_MAX * slot + (TRAY_MAX - 1) * gap;
  let x0 = (W - totalW) / 2 - 60;
  const shakeX = game.shake > 0 ? Math.sin(game.time * 60) * 6 : 0;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('YOUR WORD — click falling letters, or type them', 24, trayY - 12);
  for (let i = 0; i < TRAY_MAX; i++) {
    const x = x0 + i * (slot + gap) + shakeX;
    const letter = game.tray[i];
    ctx.fillStyle = letter ? tileColor(letter.value) : COLORS.tray;
    roundRect(ctx, x, trayY, slot, slot, 9);
    ctx.fill();
    ctx.strokeStyle = game.flash === 'good' ? COLORS.green : game.flash === 'bad' ? COLORS.red : COLORS.trayEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (letter) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter.ch, x + slot / 2, trayY + slot / 2 + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }
  const word = trayWord(game);
  if (word.length > 0) {
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    const wordW = ctx.measureText(word).width; // measured in the word's own font
    ctx.fillStyle = game.flash === 'bad' ? COLORS.red : COLORS.hud;
    ctx.textAlign = 'left';
    ctx.fillText(word, 24, trayY + slot + 30);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(word.length >= 3 ? 'press ENTER to spell it' : `need ${3 - word.length} more letter${3 - word.length === 1 ? '' : 's'}`, 24 + wordW + 16, trayY + slot + 30);
  }
  // SUBMIT / CLEAR buttons
  const sub = submitButtonRect();
  ctx.fillStyle = COLORS.button;
  roundRect(ctx, sub.x, sub.y, sub.w, sub.h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.buttonEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPELL ✓', sub.x + sub.w / 2, sub.y + sub.h / 2 + 1);
  const clr = clearButtonRect();
  ctx.fillStyle = COLORS.clear;
  roundRect(ctx, clr.x, clr.y, clr.w, clr.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#a86a9a';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CLEAR', clr.x + clr.w / 2, clr.y + clr.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawPopups(ctx, game) {
  ctx.textAlign = 'center';
  for (const p of game.popups) {
    ctx.globalAlpha = Math.min(1, p.ttl / 0.5);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawHowto(ctx, game) {
  ctx.fillStyle = 'rgba(10,10,32,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('LETTERFALL', W / 2, 130);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Catch falling letters. Spell real words. Don\'t let them land.', W / 2, 168);
  const lines = [
    'THE TWIST — you do not type words that are shown to you. Letters rain down',
    'in lanes, and YOU decide what word to build from the letters you catch.',
    'A long word from rare letters beats a short easy one, every time.',
    '',
    'HOW TO PLAY',
    '• Click a falling letter — or press its key — to catch it into your tray.',
    '• Catch up to 8 letters, then press ENTER (or SPELL ✓) to spell the word.',
    '• A real word scores length² × 10 plus letter points. Chain words fast for COMBO ×2, ×3…',
    '• A letter that hits the floor costs 1 life. 3 lives, then the game is over.',
    '• Every 4 words the level rises and the letters fall faster.',
    '',
    'CONTROLS — mouse click · letter keys to catch · ENTER to spell · BACKSPACE to drop a letter',
  ];
  ctx.fillStyle = '#e8eaf6';
  ctx.font = '17px "Trebuchet MS", Verdana, sans-serif';
  let y = 210;
  for (const line of lines) {
    if (line === '') { y += 10; continue; }
    if (line === 'HOW TO PLAY' || line === 'CONTROLS — mouse click · letter keys to catch · ENTER to spell · BACKSPACE to drop a letter') {
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
    } else {
      ctx.fillStyle = '#e8eaf6';
      ctx.font = '17px "Trebuchet MS", Verdana, sans-serif';
    }
    ctx.fillText(line, W / 2, y);
    y += 26;
  }
  ctx.fillStyle = COLORS.button;
  roundRect(ctx, W / 2 - 130, 520, 260, 54, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.buttonEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('▶  START PLAYING', W / 2, 548);
  ctx.textBaseline = 'alphabetic';
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10,10,32,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.red;
  ctx.font = 'bold 52px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('GAME OVER', W / 2, 170);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(game.overReason || 'The letters hit the floor.', W / 2, 202);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('FINAL SCORE', W / 2, 262);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 72px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(String(game.score), W / 2, 336);
  ctx.fillStyle = '#e8eaf6';
  ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`Words spelled: ${game.wordsFound}    ·    Level reached: ${game.level}`, W / 2, 382);
  if (game.bestWord) {
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`Best word: ${game.bestWord}  (+${game.bestScore})`, W / 2, 414);
  }
  ctx.fillStyle = COLORS.button;
  roundRect(ctx, W / 2 - 110, 460, 220, 54, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.buttonEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('↻  PLAY AGAIN', W / 2, 488);
  ctx.textBaseline = 'alphabetic';
}

export function draw(ctx, game) {
  drawBackground(ctx);
  drawHud(ctx, game);
  if (game.mode === 'playing' || game.mode === 'over') {
    for (const l of game.letters) drawLetterTile(ctx, l);
    drawTray(ctx, game);
    drawPopups(ctx, game);
  }
  if (game.mode === 'howto') drawHowto(ctx, game);
  if (game.mode === 'over') drawGameOver(ctx, game);
}
