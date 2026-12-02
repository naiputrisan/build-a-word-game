// engine.js — LETTERFALL's rules and state. No DOM here: the engine only
// tracks letters, the tray, score, lives and levels; render.js draws it and
// main.js wires input. Pure logic, so the rules are easy to test alone.

import { drawLetter, isWord, LETTER_VALUES } from './words.js';

export const LANES = 8;
export const TRAY_MAX = 8;
export const START_LIVES = 3;
export const WORDS_PER_LEVEL = 4;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newGame(rng) {
  return {
    rng,
    mode: 'howto', // 'howto' | 'playing' | 'over'
    letters: [], // {id, ch, lane, y, speed, value, caught}
    tray: [], // caught letters, in catch order
    score: 0,
    lives: START_LIVES,
    level: 1,
    wordsFound: 0,
    bestWord: '',
    bestScore: 0,
    combo: 0,
    lastSubmitAt: 0,
    spawnIn: 0.4,
    time: 0,
    popups: [], // {x, y, text, color, ttl}
    shake: 0, // tray shake timer for a rejected word
    flash: '', // 'good' | 'bad' — tray flash after a submit
    flashTtl: 0,
    overReason: '',
  };
}

export function laneX(lane, width) {
  const margin = 70;
  const span = width - margin * 2;
  return margin + (lane + 0.5) * (span / LANES);
}

export function fallSpeed(level) {
  return 52 + (level - 1) * 9;
}

export function spawnInterval(level) {
  return Math.max(0.42, 0.95 - (level - 1) * 0.08);
}

let nextId = 1;

export function spawnLetter(game, width) {
  const lane = Math.floor(game.rng() * LANES);
  const ch = drawLetter(game.rng);
  game.letters.push({
    id: nextId++,
    ch,
    lane,
    y: 102, // below the HUD bar and its subtext, so a fresh letter never covers the score
    speed: fallSpeed(game.level) * (0.85 + game.rng() * 0.3),
    value: LETTER_VALUES[ch],
  });
}

// Catch a falling letter into the tray. Returns the letter or null.
export function catchLetter(game, letter) {
  if (game.tray.length >= TRAY_MAX) return null;
  game.letters = game.letters.filter((l) => l.id !== letter.id);
  game.tray.push(letter);
  return letter;
}

// The lowest falling letter of the given character (keyboard catch).
export function lowestLetterOf(game, ch) {
  let best = null;
  for (const l of game.letters) {
    if (l.ch === ch && (!best || l.y > best.y)) best = l;
  }
  return best;
}

export function trayWord(game) {
  return game.tray.map((l) => l.ch).join('');
}

function addPopup(game, x, y, text, color) {
  game.popups.push({ x, y, text, color, ttl: 1.1 });
}

// Submit the tray as a word. Returns 'good' | 'bad' | 'empty'.
export function submitTray(game) {
  const word = trayWord(game);
  if (word.length < 3) {
    game.flash = 'bad';
    game.flashTtl = 0.5;
    game.shake = 0.35;
    return 'empty';
  }
  if (!isWord(word)) {
    game.flash = 'bad';
    game.flashTtl = 0.5;
    game.shake = 0.35;
    return 'bad';
  }
  const base = word.length * word.length * 10;
  const bonus = game.tray.reduce((s, l) => s + l.value, 0) * 5;
  const now = game.time;
  const combo = now - game.lastSubmitAt < 5 ? game.combo + 1 : 1;
  game.combo = combo;
  game.lastSubmitAt = now;
  const points = (base + bonus) * combo;
  game.score += points;
  game.wordsFound += 1;
  if (points > game.bestScore) {
    game.bestScore = points;
    game.bestWord = word;
  }
  addPopup(game, 480, 470, `+${points}  ${word}`, '#7CFC9A');
  if (combo > 1) addPopup(game, 480, 505, `COMBO x${combo}`, '#ffd166');
  game.tray = [];
  game.flash = 'good';
  game.flashTtl = 0.5;
  if (game.wordsFound % WORDS_PER_LEVEL === 0) {
    game.level += 1;
    addPopup(game, 480, 300, `LEVEL ${game.level} — faster!`, '#ffd166');
  }
  return 'good';
}

// Return the last caught letter to the tray's end (Backspace), or clear all.
export function dropLast(game) {
  game.tray.pop();
}
export function clearTray(game) {
  game.tray = [];
}

export function startGame(game) {
  game.mode = 'playing';
  game.letters = [];
  game.tray = [];
  game.score = 0;
  game.lives = START_LIVES;
  game.level = 1;
  game.wordsFound = 0;
  game.bestWord = '';
  game.bestScore = 0;
  game.combo = 0;
  game.lastSubmitAt = 0;
  game.spawnIn = 0.3;
  game.time = 0;
  game.popups = [];
  game.overReason = '';
}

export function update(game, dt, width, height) {
  if (game.mode !== 'playing') return;
  game.time += dt;
  game.spawnIn -= dt;
  if (game.spawnIn <= 0) {
    spawnLetter(game, width);
    game.spawnIn = spawnInterval(game.level) * (0.8 + game.rng() * 0.4);
  }
  const floorY = height - 118; // letters die at the tray line
  const landed = [];
  for (const l of game.letters) {
    l.y += l.speed * dt;
    if (l.y >= floorY) landed.push(l);
  }
  if (landed.length > 0) {
    game.letters = game.letters.filter((l) => !landed.includes(l));
    game.lives -= landed.length;
    game.combo = 0;
    addPopup(game, 480, 300, landed.length > 1 ? `${landed.length} letters hit the floor! -${landed.length} life` : 'A letter hit the floor! -1 life', '#ff6b6b');
    if (game.lives <= 0) {
      game.lives = 0;
      game.mode = 'over';
      game.overReason = 'The letters hit the floor.';
    }
  }
  for (const p of game.popups) {
    p.y -= 26 * dt;
    p.ttl -= dt;
  }
  game.popups = game.popups.filter((p) => p.ttl > 0);
  if (game.shake > 0) game.shake -= dt;
  if (game.flashTtl > 0) {
    game.flashTtl -= dt;
    if (game.flashTtl <= 0) game.flash = '';
  }
}
