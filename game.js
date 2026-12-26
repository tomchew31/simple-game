// Settings: change these to adjust the game.
const GRID = 20;          // squares per side
const START_SPEED = 140;  // milliseconds per move (lower is faster)
const MIN_SPEED = 65;     // fastest the game can get
const SPEED_STEP = 10;    // how much faster each level is
const FOOD_PER_LEVEL = 5; // food needed to reach the next level
const ROCKS_PER_LEVEL = 3; // rocks added at each new level
const MAX_ROCKS = 21;     // most rocks on the board
const VOLUME = 0.12;      // 0 is silent, 1 is loudest

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const KEYS = {
  arrowup: 'up', w: 'up',
  arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left',
  arrowright: 'right', d: 'right',
};

// True on phones and tablets, where the on-screen buttons are shown.
const isTouch = window.matchMedia('(pointer: coarse)').matches;

const byId = (id) => document.getElementById(id);
const canvas = byId('game');
const ctx = canvas.getContext('2d');
const cell = canvas.width / GRID;

let snake, direction, turns, food, rocks, score, level, timer;
let state = 'ready'; // ready, playing, paused or over
let best = Number(load('snake-best')) || 0;
let muted = load('snake-muted') === 'yes';
let audio; // created on the first click or key press, as browsers require

function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage is unavailable */ }
}

// Each sound is a list of notes: [frequency in Hz, length in seconds].
const SOUNDS = {
  eat: [[520, 0.06], [780, 0.08]],
  level: [[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.18]],
  over: [[330, 0.14], [247, 0.14], [165, 0.3]],
  win: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.12], [1319, 0.35]],
};

function startAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audio = audio || new Audio();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function playSound(name) {
  if (muted || !audio) return;
  let time = audio.currentTime;
  for (const [frequency, length] of SOUNDS[name]) {
    const note = audio.createOscillator();
    const gain = audio.createGain();
    note.type = 'triangle';
    note.frequency.value = frequency;
    gain.gain.setValueAtTime(VOLUME, time);
    gain.gain.linearRampToValueAtTime(0, time + length);
    note.connect(gain).connect(audio.destination);
    note.start(time);
    note.stop(time + length);
    time += length;
  }
}

function setMuted(value) {
  muted = value;
  save('snake-muted', muted ? 'yes' : 'no');
  byId('sound').textContent = muted ? 'Sound: off' : 'Sound: on';
}

function reset() {
  snake = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
  direction = DIRECTIONS.right;
  turns = [];
  rocks = [];
  score = 0;
  level = 1;
  byId('toast').classList.remove('show');
  food = placeFood();
  updateScore();
  draw();
}

const isAt = (list, x, y) => list.some((s) => s.x === x && s.y === y);

function emptySquares() {
  const empty = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!isAt(snake, x, y) && !isAt(rocks, x, y)) empty.push({ x, y });
    }
  }
  return empty;
}

// Picks a random square, or null when there is none left.
function pick(squares) {
  return squares.length ? squares[Math.floor(Math.random() * squares.length)] : null;
}

function placeFood() {
  return pick(emptySquares());
}

// Rocks stay off the edges and never touch each other, so every square can be
// reached without a dead end. They also keep clear of the snake's head.
function addRocks() {
  const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  for (let i = 0; i < ROCKS_PER_LEVEL && rocks.length < MAX_ROCKS; i++) {
    const rock = pick(emptySquares().filter((s) =>
      s.x > 0 && s.y > 0 && s.x < GRID - 1 && s.y < GRID - 1
      && distance(s, snake[0]) > 4
      && rocks.every((r) => distance(s, r) > 1)));
    if (!rock) return;
    rocks.push(rock);
  }
}

function levelUp() {
  level++;
  addRocks();
  playSound('level');
  const toast = byId('toast');
  toast.textContent = `Level ${level}`;
  toast.classList.remove('show');
  void toast.offsetWidth; // restarts the animation
  toast.classList.add('show');
}

function step() {
  if (turns.length) direction = turns.shift();
  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
  const eating = head.x === food.x && head.y === food.y;
  // The tail moves away this turn unless the snake is growing.
  const body = eating ? snake : snake.slice(0, -1);
  const hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID;
  const hitSelf = isAt(body, head.x, head.y);
  const hitRock = isAt(rocks, head.x, head.y);
  if (hitWall || hitSelf || hitRock) return finish('Game over');

  snake = [head, ...body];
  if (eating) {
    score++;
    best = Math.max(best, score);
    if (score % FOOD_PER_LEVEL === 0) levelUp(); else playSound('eat');
    updateScore();
    food = placeFood();
    if (!food) return finish('You win!', 'win');
  }
  draw();
  schedule();
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(step, Math.max(MIN_SPEED, START_SPEED - (level - 1) * SPEED_STEP));
}

function play() {
  startAudio();
  if (state !== 'paused') reset();
  state = 'playing';
  byId('message').hidden = true;
  byId('pause').textContent = 'Pause';
  schedule();
}

function pause() {
  clearTimeout(timer);
  state = 'paused';
  byId('pause').textContent = 'Play';
  showMessage('Paused', isTouch ? 'Tap Continue to keep playing.' : 'Press Space to continue.', 'Continue');
}

function finish(title, sound = 'over') {
  clearTimeout(timer);
  state = 'over';
  byId('pause').textContent = 'Play';
  save('snake-best', best);
  playSound(sound);
  draw();
  showMessage(title, `You scored ${score} and reached level ${level}.`, 'Play again');
}

function showMessage(title, text, button) {
  byId('title').textContent = title;
  byId('text').textContent = text;
  byId('start').textContent = button;
  byId('message').hidden = false;
}

function updateScore() {
  byId('score').textContent = score;
  byId('best').textContent = best;
  byId('level').textContent = level;
}

function turn(name) {
  if (state !== 'playing' || turns.length >= 2) return;
  const next = DIRECTIONS[name];
  const last = turns[turns.length - 1] || direction;
  // Ignore repeats and direct reversals.
  if (next.x === last.x || next.y === last.y) return;
  turns.push(next);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (food) {
    ctx.fillStyle = '#f2b84b';
    ctx.beginPath();
    ctx.arc((food.x + 0.5) * cell, (food.y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8b9a90';
  rocks.forEach((r) => {
    ctx.beginPath();
    ctx.moveTo((r.x + 0.3) * cell, (r.y + 0.08) * cell);
    ctx.lineTo((r.x + 0.75) * cell, (r.y + 0.12) * cell);
    ctx.lineTo((r.x + 0.95) * cell, (r.y + 0.55) * cell);
    ctx.lineTo((r.x + 0.8) * cell, (r.y + 0.92) * cell);
    ctx.lineTo((r.x + 0.15) * cell, (r.y + 0.9) * cell);
    ctx.lineTo((r.x + 0.05) * cell, (r.y + 0.45) * cell);
    ctx.fill();
  });
  snake.forEach((s, i) => {
    ctx.fillStyle = i === 0 ? '#c9ef9b' : '#7fbf5f';
    ctx.fillRect(s.x * cell + 1, s.y * cell + 1, cell - 2, cell - 2);
  });
}

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const name = KEYS[event.key.toLowerCase()];
  if (name) {
    event.preventDefault();
    turn(name);
  } else if (event.key === ' ') {
    event.preventDefault();
    if (event.repeat) return;
    if (state === 'playing') pause(); else play();
  } else if (event.key.toLowerCase() === 'm' && !event.repeat) {
    setMuted(!muted);
  }
});

document.querySelectorAll('[data-dir]').forEach((button) => {
  button.addEventListener('pointerdown', () => turn(button.dataset.dir));
});

byId('start').addEventListener('click', (event) => {
  event.currentTarget.blur();
  play();
});

byId('pause').addEventListener('click', () => {
  if (state === 'playing') pause(); else play();
});

byId('sound').addEventListener('click', (event) => {
  event.currentTarget.blur();
  setMuted(!muted);
});

window.addEventListener('blur', () => { if (state === 'playing') pause(); });

if (isTouch) byId('text').textContent = 'Tap the arrows below to move.';
setMuted(muted);
reset();
