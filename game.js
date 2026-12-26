// Settings: change these to adjust the game.
const GRID = 20;          // squares per side
const START_SPEED = 140;  // milliseconds per move (lower is faster)
const MIN_SPEED = 65;     // fastest the game can get
const SPEED_STEP = 3;     // how much faster after each food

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

const byId = (id) => document.getElementById(id);
const canvas = byId('game');
const ctx = canvas.getContext('2d');
const cell = canvas.width / GRID;

let snake, direction, turns, food, score, timer;
let state = 'ready'; // ready, playing, paused or over
let best = loadBest();

function loadBest() {
  try { return Number(localStorage.getItem('snake-best')) || 0; } catch { return 0; }
}

function saveBest() {
  try { localStorage.setItem('snake-best', best); } catch { /* storage is unavailable */ }
}

function reset() {
  snake = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
  direction = DIRECTIONS.right;
  turns = [];
  score = 0;
  food = placeFood();
  updateScore();
  draw();
}

// Picks a random empty square, or null when the board is full.
function placeFood() {
  const empty = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!snake.some((s) => s.x === x && s.y === y)) empty.push({ x, y });
    }
  }
  return empty.length ? empty[Math.floor(Math.random() * empty.length)] : null;
}

function step() {
  if (turns.length) direction = turns.shift();
  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
  const eating = head.x === food.x && head.y === food.y;
  // The tail moves away this turn unless the snake is growing.
  const body = eating ? snake : snake.slice(0, -1);
  const hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID;
  const hitSelf = body.some((s) => s.x === head.x && s.y === head.y);
  if (hitWall || hitSelf) return finish('Game over');

  snake = [head, ...body];
  if (eating) {
    score++;
    best = Math.max(best, score);
    updateScore();
    food = placeFood();
    if (!food) return finish('You win!');
  }
  draw();
  schedule();
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(step, Math.max(MIN_SPEED, START_SPEED - score * SPEED_STEP));
}

function play() {
  if (state !== 'paused') reset();
  state = 'playing';
  byId('message').hidden = true;
  schedule();
}

function pause() {
  clearTimeout(timer);
  state = 'paused';
  showMessage('Paused', 'Press Space to continue.', 'Continue');
}

function finish(title) {
  clearTimeout(timer);
  state = 'over';
  saveBest();
  draw();
  showMessage(title, `You scored ${score}.`, 'Play again');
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
  }
});

document.querySelectorAll('[data-dir]').forEach((button) => {
  button.addEventListener('pointerdown', () => turn(button.dataset.dir));
});

byId('start').addEventListener('click', (event) => {
  event.currentTarget.blur();
  play();
});

window.addEventListener('blur', () => { if (state === 'playing') pause(); });

reset();
