// main.js — LETTERFALL's bootstrap: input, the game loop, and the three
// screenshot scenes (?shot=start | play | end). Everything runs offline:
// no network, no assets outside game/.

import { newGame, startGame, update, catchLetter, lowestLetterOf, submitTray, dropLast, clearTray, mulberry32, spawnLetter, laneX } from './engine.js';
import { draw, W, H, submitButtonRect, clearButtonRect } from './render.js';
import { LETTER_VALUES } from './words.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

const game = newGame(mulberry32(seed));
window.__letterfall = game; // test hook: playtest scripts read mode/score/tray

// ---- tiny sounds: two WebAudio blips, no audio files, silent until a click ----
let audioCtx = null;
function blip(freq, dur, type = 'sine', gain = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // sound is decoration; a browser without audio still plays fine
  }
}

// ---- screenshot scenes: a fixed, readable state for each shot ----
function stagePlayShot() {
  startGame(game);
  game.score = 340;
  game.level = 2;
  game.wordsFound = 3;
  game.combo = 2;
  game.lastSubmitAt = 0;
  // a tray mid-word, spelling PLAY
  for (const ch of 'PLAY') {
    game.tray.push({ id: 900 + ch.charCodeAt(0), ch, lane: 0, y: 0, speed: 0, value: LETTER_VALUES[ch] });
  }
  // letters already falling at readable heights
  const staged = [
    ['G', 1, 150], ['A', 2, 230], ['R', 3, 120], ['D', 4, 290],
    ['E', 5, 190], ['N', 6, 250], ['S', 0, 330], ['T', 7, 170],
    ['O', 3, 380], ['M', 5, 340],
  ];
  let id = 100;
  for (const [ch, lane, y] of staged) {
    game.letters.push({ id: id++, ch, lane, y, speed: 55, value: LETTER_VALUES[ch] });
  }
  game.popups.push({ x: 480, y: 300, text: '+160  PLAY', color: '#7CFC9A', ttl: 9 });
}

function stageEndShot() {
  startGame(game);
  game.score = 1240;
  game.level = 4;
  game.wordsFound = 9;
  game.bestWord = 'GARDEN';
  game.bestScore = 310;
  game.lives = 0;
  game.mode = 'over';
  game.overReason = 'The letters hit the floor.';
}

if (shot === 'play') stagePlayShot();
else if (shot === 'end') stageEndShot();
else game.mode = 'howto'; // 'start' and the plain page both open on how-to-play

// ---- input ----
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * W,
    y: ((evt.clientY - rect.top) / rect.height) * H,
  };
}

function inRect(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

canvas.addEventListener('click', (evt) => {
  const p = canvasPos(evt);
  if (game.mode === 'howto') {
    if (p.y >= 520 && p.y <= 574 && p.x >= W / 2 - 130 && p.x <= W / 2 + 130) {
      startGame(game);
      blip(660, 0.08);
    }
    return;
  }
  if (game.mode === 'over') {
    if (p.y >= 460 && p.y <= 514 && p.x >= W / 2 - 110 && p.x <= W / 2 + 110) {
      startGame(game);
      blip(660, 0.08);
    }
    return;
  }
  if (inRect(p, submitButtonRect())) {
    const result = submitTray(game);
    blip(result === 'good' ? 880 : 180, 0.12, result === 'good' ? 'sine' : 'square', 0.04);
    return;
  }
  if (inRect(p, clearButtonRect())) {
    clearTray(game);
    return;
  }
  // catch a falling letter by clicking its tile
  for (const l of game.letters) {
    const x = laneX(l.lane, W);
    if (Math.abs(p.x - x) <= 30 && Math.abs(p.y - l.y) <= 30) {
      catchLetter(game, l);
      blip(520 + LETTER_VALUES[l.ch] * 40, 0.06);
      return;
    }
  }
});

window.addEventListener('keydown', (evt) => {
  if (evt.key === 'Enter' || evt.key === ' ') {
    if (game.mode === 'howto' || game.mode === 'over') {
      startGame(game);
      blip(660, 0.08);
    } else {
      const result = submitTray(game);
      blip(result === 'good' ? 880 : 180, 0.12, result === 'good' ? 'sine' : 'square', 0.04);
    }
    evt.preventDefault();
    return;
  }
  if (game.mode !== 'playing') return;
  if (evt.key === 'Backspace') {
    dropLast(game);
    evt.preventDefault();
    return;
  }
  if (evt.key === 'Escape') {
    clearTray(game);
    return;
  }
  const ch = evt.key.toUpperCase();
  if (/^[A-Z]$/.test(ch)) {
    const letter = lowestLetterOf(game, ch);
    if (letter) {
      catchLetter(game, letter);
      blip(520 + LETTER_VALUES[ch] * 40, 0.06);
    }
  }
});

// ---- loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.mode === 'playing') update(game, dt, W, H);
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
