const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// HUD & Overlay Elements
const scoreEl = document.getElementById("scoreValue");
const highScoreEl = document.getElementById("highScoreValue");
const livesEl = document.getElementById("livesValue");
const finalScoreEl = document.getElementById("finalScoreValue");

const startScreen = document.getElementById("startScreen");
const pauseScreen = document.getElementById("pauseScreen");
const gameOverScreen = document.getElementById("gameOverScreen");

const startBtn = document.getElementById("startBtn");
const resumeBtn = document.getElementById("resumeBtn");
const restartBtn = document.getElementById("restartBtn");

// Game States
const GAME_STATE = {
  START: "START",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAME_OVER: "GAME_OVER",
};

let currentState = GAME_STATE.START;
let score = 0;
let highScore = Number(localStorage.getItem("starCollectorHighScore")) || 0;
let lives = 3;
let lastTime = 0;
let spawnTimer = 0;
let spawnInterval = 1.1; // seconds

highScoreEl.textContent = highScore;

// Input State
const keys = {
  left: false,
  right: false,
};

// Player Object
const player = {
  width: 72,
  height: 22,
  x: canvas.width / 2 - 36,
  y: canvas.height - 48,
  speed: 420,
  color: "#38bdf8",
};

// Background Starfield
const bgStars = Array.from({ length: 70 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  radius: Math.random() * 1.6 + 0.4,
  speed: Math.random() * 25 + 10,
}));

// Collectible Stars
let stars = [];

function resetGame() {
  score = 0;
  lives = 3;
  spawnTimer = 0;
  spawnInterval = 1.1;
  stars = [];
  player.x = canvas.width / 2 - player.width / 2;
  updateHUD();
}

function updateHUD() {
  scoreEl.textContent = score;
  livesEl.textContent = lives;
  if (score > highScore) {
    highScore = score;
    highScoreEl.textContent = highScore;
    localStorage.setItem("starCollectorHighScore", String(highScore));
  }
}

function showOverlay(overlay) {
  startScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  if (overlay) {
    overlay.classList.remove("hidden");
  }
}

function startGame() {
  resetGame();
  currentState = GAME_STATE.PLAYING;
  showOverlay(null);
  lastTime = performance.now();
}

function togglePause() {
  if (currentState === GAME_STATE.PLAYING) {
    currentState = GAME_STATE.PAUSED;
    showOverlay(pauseScreen);
  } else if (currentState === GAME_STATE.PAUSED) {
    currentState = GAME_STATE.PLAYING;
    showOverlay(null);
    lastTime = performance.now();
  }
}

function triggerGameOver() {
  currentState = GAME_STATE.GAME_OVER;
  finalScoreEl.textContent = score;
  showOverlay(gameOverScreen);
}

function spawnStar() {
  const radius = 12;
  stars.push({
    x: radius + Math.random() * (canvas.width - radius * 2),
    y: -radius,
    radius,
    speed: 140 + Math.min(score * 3, 220),
    rotation: 0,
    rotationSpeed: (Math.random() - 0.5) * 3,
  });
}

function update(dt) {
  // Always animate background starfield
  for (const bg of bgStars) {
    bg.y += bg.speed * dt;
    if (bg.y > canvas.height) {
      bg.y = 0;
      bg.x = Math.random() * canvas.width;
    }
  }

  if (currentState !== GAME_STATE.PLAYING) return;

  // Player Movement
  if (keys.left) {
    player.x -= player.speed * dt;
  }
  if (keys.right) {
    player.x += player.speed * dt;
  }
  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));

  // Spawn Collectible Stars
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    spawnTimer = 0;
    spawnStar();
    spawnInterval = Math.max(0.4, 1.1 - score * 0.01);
  }

  // Update Collectible Stars & Check Collisions
  for (let i = stars.length - 1; i >= 0; i--) {
    const star = stars[i];
    star.y += star.speed * dt;
    star.rotation += star.rotationSpeed * dt;

    // AABB / Circle-Rect Collision with Player
    const hitX = star.x + star.radius > player.x && star.x - star.radius < player.x + player.width;
    const hitY = star.y + star.radius > player.y && star.y - star.radius < player.y + player.height;

    if (hitX && hitY) {
      score += 1;
      stars.splice(i, 1);
      updateHUD();
      continue;
    }

    // Missed Star
    if (star.y - star.radius > canvas.height) {
      stars.splice(i, 1);
      lives -= 1;
      updateHUD();
      if (lives <= 0) {
        triggerGameOver();
        return;
      }
    }
  }
}

function drawStarShape(x, y, spikes, outerRadius, innerRadius, rotation) {
  let rot = (Math.PI / 2) * 3 + rotation;
  const step = Math.PI / spikes;

  ctx.beginPath();
  ctx.moveTo(x + Math.cos(rot) * outerRadius, y + Math.sin(rot) * outerRadius);
  for (let i = 0; i < spikes; i++) {
    rot += step;
    ctx.lineTo(x + Math.cos(rot) * innerRadius, y + Math.sin(rot) * innerRadius);
    rot += step;
    ctx.lineTo(x + Math.cos(rot) * outerRadius, y + Math.sin(rot) * outerRadius);
  }
  ctx.closePath();
  ctx.fillStyle = "#facc15";
  ctx.shadowColor = "rgba(250, 204, 21, 0.7)";
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function draw() {
  // Clear Canvas
  ctx.fillStyle = "#030712";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw Background Starfield
  ctx.fillStyle = "rgba(248, 250, 252, 0.65)";
  for (const bg of bgStars) {
    ctx.beginPath();
    ctx.arc(bg.x, bg.y, bg.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw Collectible Stars
  for (const star of stars) {
    drawStarShape(star.x, star.y, 5, star.radius, star.radius * 0.48, star.rotation);
  }

  // Draw Player Collector
  ctx.fillStyle = player.color;
  ctx.shadowColor = "rgba(56, 189, 248, 0.6)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.roundRect(player.x, player.y, player.width, player.height, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

// Event Listeners
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = true;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = true;
  } else if (e.key === "p" || e.key === "P") {
    togglePause();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = false;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = false;
  }
});

startBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", togglePause);
restartBtn.addEventListener("click", startGame);

// Start render loop
lastTime = performance.now();
requestAnimationFrame(gameLoop);
