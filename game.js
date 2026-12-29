const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// HUD & Overlay Elements
const levelEl = document.getElementById("levelValue");
const guideBannerEl = document.getElementById("guideBanner");
const scoreEl = document.getElementById("scoreValue");
const targetEl = document.getElementById("targetValue");
const timerEl = document.getElementById("timerValue");
const highScoreEl = document.getElementById("highScoreValue");
const livesEl = document.getElementById("livesValue");
const energyHudItemEl = document.getElementById("energyHudItem");
const energyEl = document.getElementById("energyValue");
const finalScoreEl = document.getElementById("finalScoreValue");
const gameOverTitleEl = document.getElementById("gameOverTitle");

const startScreen = document.getElementById("startScreen");
const pauseScreen = document.getElementById("pauseScreen");
const victoryScreen = document.getElementById("victoryScreen");
const gameOverScreen = document.getElementById("gameOverScreen");

const startBtn = document.getElementById("startBtn");
const resumeBtn = document.getElementById("resumeBtn");
const pauseRestartBtn = document.getElementById("pauseRestartBtn");
const continueBtn = document.getElementById("continueBtn");
const restartBtn = document.getElementById("restartBtn");
const musicToggleBtn = document.getElementById("musicToggleBtn");
const victoryTitleEl = document.getElementById("victoryTitle");
const victoryMessageEl = document.getElementById("victoryMessage");

// Game States
const GAME_STATE = {
  START: "START",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
};

let currentState = GAME_STATE.START;
let level = 1;
let score = 0;
let targetScore = 10;
let timeLeft = 120;
let highScore = Number(localStorage.getItem("starCollectorHighScore")) || 0;
let lives = 3;
let energy = 100;
let lastTime = 0;
let spawnTimer = 0;
let spawnInterval = 1.4; // Beginner-friendly Level 1 pacing
let hasMoved = false;
let hasCollected = false;

highScoreEl.textContent = highScore;
targetEl.textContent = targetScore;

// Web Audio API: Space Music & Sound Effects
let audioCtx = null;
let musicEnabled = true;
let musicInterval = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "sine", volume = 0.12, slideTo = null) {
  if (!audioCtx || !musicEnabled) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
  }
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playSfx(event) {
  initAudio();
  if (!audioCtx || !musicEnabled) return;
  if (event === "collect") {
    playTone(587.33, 0.12, "sine", 0.14, 880);
  } else if (event === "switch") {
    playTone(330, 0.25, "triangle", 0.14, 660);
  } else if (event === "hit") {
    playTone(140, 0.22, "sawtooth", 0.16, 45);
  } else if (event === "victory") {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.22, "triangle", 0.13), idx * 90);
    });
  }
}

function startSpaceMusic() {
  initAudio();
  if (musicInterval || !musicEnabled) return;
  const spaceNotes = [130.81, 164.81, 196.0, 246.94, 196.0, 164.81];
  let step = 0;
  musicInterval = setInterval(() => {
    if (!musicEnabled || currentState !== GAME_STATE.PLAYING) return;
    playTone(spaceNotes[step % spaceNotes.length], 0.7, "sine", 0.045);
    step += 1;
  }, 650);
}

function toggleMusic() {
  musicEnabled = !musicEnabled;
  musicToggleBtn.textContent = musicEnabled ? "Music: On" : "Music: Off";
  if (musicEnabled) {
    startSpaceMusic();
  } else if (musicInterval) {
    clearInterval(musicInterval);
    musicInterval = null;
  }
}
// Input State
const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
};

// Player Object
const player = {
  width: 72,
  height: 36,
  x: canvas.width / 2 - 36,
  baseY: canvas.height - 58,
  y: canvas.height - 58,
  vx: 0,
  vy: 0,
  maxSpeed: 520,
  thrust: 2600,
  reverseThrust: 3600, // Extra responsiveness when counter-thrusting
  orbitalDrag: 2.2,    // Exponential space drag for smooth zero-G glide
  orbitalPhase: 0,
  tilt: 0,
  color: "#38bdf8",
};

// Background Starfield (multi-layered twinkling stars)
const bgStars = Array.from({ length: 95 }, () => {
  const colors = ["#f8fafc", "#bae6fd", "#fde68a", "#e9d5ff"];
  return {
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: Math.random() * 1.8 + 0.4,
    speed: Math.random() * 28 + 8,
    alpha: Math.random() * 0.6 + 0.35,
    twinkleSpeed: Math.random() * 2.5 + 1,
    phase: Math.random() * Math.PI * 2,
    color: colors[Math.floor(Math.random() * colors.length)],
  };
});

// Background Planets
const planets = [
  {
    x: 150,
    y: 130,
    radius: 42,
    colorInner: "#38bdf8",
    colorOuter: "#1e3a8a",
    glow: "rgba(56, 189, 248, 0.35)",
    hasRing: true,
    ringColor: "rgba(186, 230, 253, 0.45)",
    speed: 4,
  },
  {
    x: 650,
    y: 220,
    radius: 28,
    colorInner: "#c084fc",
    colorOuter: "#4c1d95",
    glow: "rgba(192, 132, 252, 0.35)",
    hasRing: false,
    speed: 6,
  },
];

// Nebula Clouds
const nebulae = [
  { x: 200, y: 180, radius: 210, color: "rgba(139, 92, 246, 0.12)" },
  { x: 600, y: 340, radius: 240, color: "rgba(14, 165, 233, 0.1)" },
  { x: 420, y: 100, radius: 180, color: "rgba(236, 72, 153, 0.07)" },
];

// Collectible Stars, Obstacles, Environmental Switches & Particles
let stars = [];
let obstacles = [];
let switches = [];
let particles = [];
let obstacleTimer = 0;
let obstacleInterval = 2.2;
let switchTimer = 0;
let switchInterval = 11;
let envEffectTimer = 0; // Active environmental switch duration (seconds)

function resetGame() {
  level = 1;
  score = 0;
  lives = 3;
  energy = 100;
  timeLeft = 120;
  targetScore = 10;
  spawnTimer = 0;
  spawnInterval = 1.4;
  hasMoved = false;
  hasCollected = false;
  stars = [];
  obstacles = [];
  switches = [];
  particles = [];
  obstacleTimer = 0;
  switchTimer = 0;
  envEffectTimer = 0;
  player.x = canvas.width / 2 - player.width / 2;
  player.y = player.baseY;
  player.vx = 0;
  player.vy = 0;
  player.orbitalPhase = 0;
  player.tilt = 0;
  updateGuideBanner();
  updateHUD();
}

function updateGuideBanner() {
  if (currentState !== GAME_STATE.PLAYING) {
    guideBannerEl.classList.add("hidden");
    return;
  }
  guideBannerEl.classList.remove("hidden");
  if (envEffectTimer > 0) {
    guideBannerEl.textContent = `Switch Active: Star Magnet & Slow-Mo (${Math.ceil(envEffectTimer)}s)`;
  } else if (!hasMoved) {
    guideBannerEl.textContent = "Step 1: Press ← → or A / D to steer your spaceship";
  } else if (!hasCollected) {
    guideBannerEl.textContent = "Step 2: Catch the glowing falling stars!";
  } else if (level >= 2) {
    guideBannerEl.textContent = `Level ${level}: Watch out for asteroids & curved star orbits!`;
  } else {
    guideBannerEl.textContent = `Great! Collect ${targetScore} stars before time runs out.`;
  }
}

function updateHUD() {
  levelEl.textContent = level;
  scoreEl.textContent = score;
  targetEl.textContent = targetScore;
  timerEl.textContent = `${Math.ceil(timeLeft)}s`;
  livesEl.textContent = lives;
  if (level >= 2) {
    energyHudItemEl.classList.remove("hidden");
    energyEl.textContent = `${Math.ceil(energy)}%`;
  } else {
    energyHudItemEl.classList.add("hidden");
  }
  if (score > highScore) {
    highScore = score;
    highScoreEl.textContent = highScore;
    localStorage.setItem("starCollectorHighScore", String(highScore));
  }
}

function showOverlay(overlay) {
  startScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  victoryScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  if (overlay) {
    overlay.classList.remove("hidden");
  }
}

function restartCurrentLevel() {
  score = 0;
  lives = 3;
  energy = 100;
  timeLeft = 120;
  targetScore = 10 + (level - 1) * 5;
  spawnTimer = 0;
  spawnInterval = Math.max(0.55, 1.4 - (level - 1) * 0.15);
  stars = [];
  obstacles = [];
  switches = [];
  particles = [];
  obstacleTimer = 0;
  switchTimer = level >= 2 ? 4 : 0;
  envEffectTimer = 0;
  player.x = canvas.width / 2 - player.width / 2;
  player.y = player.baseY;
  player.vx = 0;
  player.vy = 0;
  player.orbitalPhase = 0;
  player.tilt = 0;
  currentState = GAME_STATE.PLAYING;
  showOverlay(null);
  updateGuideBanner();
  updateHUD();
  startSpaceMusic();
  lastTime = performance.now();
}

function startGame() {
  resetGame();
  currentState = GAME_STATE.PLAYING;
  showOverlay(null);
  updateGuideBanner();
  startSpaceMusic();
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

function triggerLevelComplete() {
  currentState = GAME_STATE.LEVEL_COMPLETE;
  playSfx("victory");
  victoryTitleEl.textContent = `Level ${level} Complete!`;
  victoryMessageEl.textContent = `You collected ${score} stars! Ready for Level ${level + 1}?`;
  continueBtn.textContent = `Continue to Level ${level + 1}`;
  updateGuideBanner();
  showOverlay(victoryScreen);
}

function nextLevel() {
  level += 1;
  score = 0;
  lives = 3;
  energy = 100;
  timeLeft = 120;
  targetScore = 10 + (level - 1) * 5;
  spawnTimer = 0;
  spawnInterval = Math.max(0.55, 1.4 - (level - 1) * 0.15);
  stars = [];
  obstacles = [];
  switches = [];
  particles = [];
  obstacleTimer = 0;
  switchTimer = 4; // Spawn first switch soon in Level 2+
  envEffectTimer = 0;
  obstacleInterval = Math.max(1.2, 2.4 - (level - 2) * 0.25);
  player.x = canvas.width / 2 - player.width / 2;
  player.vx = 0;
  player.tilt = 0;
  currentState = GAME_STATE.PLAYING;
  showOverlay(null);
  updateGuideBanner();
  updateHUD();
  lastTime = performance.now();
}

function triggerGameOver(won = false, reason = "") {
  currentState = GAME_STATE.GAME_OVER;
  gameOverTitleEl.textContent = won ? "Mission Complete!" : (reason || "Out of Lives!");
  finalScoreEl.textContent = score;
  updateGuideBanner();
  showOverlay(gameOverScreen);
}

function spawnStar() {
  const isBonus = Math.random() < 0.2;
  const radius = isBonus ? 14 : 12;
  const startX = radius + 24 + Math.random() * (canvas.width - (radius + 24) * 2);

  // Level 2+ introduces curved sine and diagonal orbital paths
  let pathType = "straight";
  if (level >= 2) {
    const roll = Math.random();
    if (roll < 0.45) pathType = "sine";
    else if (roll < 0.75) pathType = "diagonal";
  }

  stars.push({
    x: startX,
    baseX: startX,
    y: -radius,
    radius,
    speed: (isBonus ? 135 : 105) + (level - 1) * 25 + Math.min(score * 3, 140),
    vx: pathType === "diagonal" ? (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 50) : 0,
    pathType,
    orbitPhase: Math.random() * Math.PI * 2,
    orbitAmp: 35 + Math.random() * 35,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 4,
    pulsePhase: Math.random() * Math.PI * 2,
    points: isBonus ? 3 : 1,
    color: isBonus ? "#38bdf8" : "#facc15",
    glowColor: isBonus ? "rgba(56, 189, 248, 0.85)" : "rgba(250, 204, 21, 0.85)",
  });
}

function spawnSwitch() {
  const radius = 15;
  switches.push({
    x: radius + 40 + Math.random() * (canvas.width - (radius + 40) * 2),
    y: -radius,
    radius,
    speed: 95,
    pulsePhase: 0,
  });
}

function spawnObstacle() {
  const radius = 16 + Math.random() * 10;
  obstacles.push({
    x: radius + 16 + Math.random() * (canvas.width - (radius + 16) * 2),
    y: -radius,
    radius,
    speed: 140 + (level - 2) * 25 + Math.random() * 60,
    vx: (Math.random() - 0.5) * 55,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 3,
  });
}

function spawnCollectParticles(x, y, color) {
  for (let i = 0; i < 12; i++) {
    const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const speed = 70 + Math.random() * 110;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: Math.random() * 2.5 + 1.5,
      alpha: 1,
      decay: 2.2 + Math.random() * 1.2,
      color,
    });
  }
}

function update(dt) {
  // Always animate background starfield and planets
  for (const bg of bgStars) {
    bg.y += bg.speed * dt;
    bg.phase += bg.twinkleSpeed * dt;
    if (bg.y > canvas.height) {
      bg.y = 0;
      bg.x = Math.random() * canvas.width;
    }
  }

  for (const planet of planets) {
    planet.y += planet.speed * dt;
    if (planet.y - planet.radius > canvas.height + 40) {
      planet.y = -planet.radius - 40;
      planet.x = 80 + Math.random() * (canvas.width - 160);
    }
  }

  if (currentState !== GAME_STATE.PLAYING) return;

  // Countdown Timer
  timeLeft -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    updateHUD();
    if (score >= targetScore) {
      triggerLevelComplete();
    } else {
      triggerGameOver(false, "Time's Up!");
    }
    return;
  }
  timerEl.textContent = `${Math.ceil(timeLeft)}s`;

  // Orbital Momentum Movement (zero-G inertia + responsive counter-thrust + Level 2+ energy management)
  const canThrust = level < 2 || energy > 0;
  if (keys.left && !keys.right && canThrust) {
    const accel = player.vx > 0 ? player.reverseThrust : player.thrust;
    player.vx -= accel * dt;
    if (level >= 2) energy = Math.max(0, energy - 22 * dt);
    if (Math.random() < 0.45) {
      particles.push({
        x: player.x + player.width - 8,
        y: player.y + player.height - 6,
        vx: 40 + Math.random() * 40,
        vy: 15 + Math.random() * 20,
        radius: 2,
        alpha: 0.75,
        decay: 3.2,
        color: "#38bdf8",
      });
    }
    if (!hasMoved) {
      hasMoved = true;
      updateGuideBanner();
    }
  } else if (keys.right && !keys.left && canThrust) {
    const accel = player.vx < 0 ? player.reverseThrust : player.thrust;
    player.vx += accel * dt;
    if (level >= 2) energy = Math.max(0, energy - 22 * dt);
    if (Math.random() < 0.45) {
      particles.push({
        x: player.x + 8,
        y: player.y + player.height - 6,
        vx: -(40 + Math.random() * 40),
        vy: 15 + Math.random() * 20,
        radius: 2,
        alpha: 0.75,
        decay: 3.2,
        color: "#38bdf8",
      });
    }
    if (!hasMoved) {
      hasMoved = true;
      updateGuideBanner();
    }
  } else {
    // Exponential orbital drag for natural space drift & energy recharge while coasting
    player.vx *= Math.exp(-player.orbitalDrag * dt);
    if (Math.abs(player.vx) < 1) player.vx = 0;
    if (level >= 2) energy = Math.min(100, energy + 14 * dt);
  }
  if (level >= 2) {
    energyEl.textContent = `${Math.ceil(energy)}%`;
  }

  player.vx = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vx));
  player.x += player.vx * dt;

  // Vertical Orbital Momentum (Up / Down arrows or W / S)
  if (keys.up && !keys.down && canThrust) {
    const accel = player.vy > 0 ? player.reverseThrust : player.thrust;
    player.vy -= accel * dt;
    if (level >= 2) energy = Math.max(0, energy - 22 * dt);
    if (!hasMoved) {
      hasMoved = true;
      updateGuideBanner();
    }
  } else if (keys.down && !keys.up && canThrust) {
    const accel = player.vy < 0 ? player.reverseThrust : player.thrust;
    player.vy += accel * dt;
    if (level >= 2) energy = Math.max(0, energy - 22 * dt);
    if (!hasMoved) {
      hasMoved = true;
      updateGuideBanner();
    }
  } else {
    player.vy *= Math.exp(-player.orbitalDrag * dt);
    if (Math.abs(player.vy) < 1) player.vy = 0;
  }

  player.vy = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vy));
  player.baseY += player.vy * dt;
  player.baseY = Math.max(48, Math.min(canvas.height - player.height - 10, player.baseY));

  // Gentle vertical orbital float
  player.orbitalPhase += dt * 2.4;
  player.y = player.baseY + Math.sin(player.orbitalPhase) * 4;

  // Clamp to canvas bounds
  if (player.x <= 0) {
    player.x = 0;
    player.vx = 0;
  } else if (player.x >= canvas.width - player.width) {
    player.x = canvas.width - player.width;
    player.vx = 0;
  }

  // Smooth banking tilt based on horizontal velocity
  const targetTilt = (player.vx / player.maxSpeed) * 0.16;
  player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 14);

  // Spawn Collectible Stars
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    spawnTimer = 0;
    spawnStar();
    spawnInterval = Math.max(0.4, 1.1 - score * 0.01);
  }

  // Environmental Switch Timer
  if (envEffectTimer > 0) {
    envEffectTimer = Math.max(0, envEffectTimer - dt);
    updateGuideBanner();
  }

  // Spawn & Update Collectible Stars & Check Collisions
  const playerCenterX = player.x + player.width / 2;
  for (let i = stars.length - 1; i >= 0; i--) {
    const star = stars[i];
    star.y += star.speed * dt;
    star.rotation += star.rotationSpeed * dt;
    star.pulsePhase += dt * 5;

    if (star.pathType === "sine") {
      star.orbitPhase += dt * 3.2;
      star.x = star.baseX + Math.sin(star.orbitPhase) * star.orbitAmp;
      star.x = Math.max(star.radius, Math.min(canvas.width - star.radius, star.x));
    } else if (star.pathType === "diagonal") {
      star.x += star.vx * dt;
      if (star.x <= star.radius || star.x >= canvas.width - star.radius) {
        star.vx *= -1;
        star.x = Math.max(star.radius, Math.min(canvas.width - star.radius, star.x));
      }
    }

    // Active Environmental Switch: Star Magnet pulls stars toward spaceship
    if (envEffectTimer > 0) {
      star.x += (playerCenterX - star.x) * 2.1 * dt;
    }

    // AABB / Circle-Rect Collision with Player
    const hitX = star.x + star.radius > player.x && star.x - star.radius < player.x + player.width;
    const hitY = star.y + star.radius > player.y && star.y - star.radius < player.y + player.height;

    if (hitX && hitY) {
      score += star.points;
      if (level >= 2) {
        energy = Math.min(100, energy + 15);
      }
      if (!hasCollected) {
        hasCollected = true;
        updateGuideBanner();
      }
      playSfx("collect");
      spawnCollectParticles(star.x, star.y, star.color);
      stars.splice(i, 1);
      updateHUD();
      if (score >= targetScore) {
        triggerLevelComplete();
        return;
      }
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

  // Spawn & Update Obstacles (Asteroids) in Level 2+
  if (level >= 2) {
    obstacleTimer += dt;
    if (obstacleTimer >= obstacleInterval) {
      obstacleTimer = 0;
      spawnObstacle();
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      const slowFactor = envEffectTimer > 0 ? 0.45 : 1;
      obs.y += obs.speed * slowFactor * dt;
      obs.x += obs.vx * slowFactor * dt;
      obs.rotation += obs.rotationSpeed * dt;

      if (obs.x <= obs.radius || obs.x >= canvas.width - obs.radius) {
        obs.vx *= -1;
      }

      const hitX = obs.x + obs.radius * 0.8 > player.x && obs.x - obs.radius * 0.8 < player.x + player.width;
      const hitY = obs.y + obs.radius * 0.8 > player.y && obs.y - obs.radius * 0.8 < player.y + player.height;

      if (hitX && hitY) {
        playSfx("hit");
        spawnCollectParticles(obs.x, obs.y, "#ef4444");
        obstacles.splice(i, 1);
        lives -= 1;
        if (level >= 2) {
          energy = Math.max(0, energy - 20);
        }
        updateHUD();
        if (lives <= 0) {
          triggerGameOver(false);
          return;
        }
        continue;
      }

      if (obs.y - obs.radius > canvas.height) {
        obstacles.splice(i, 1);
      }
    }
  }

  // Spawn & Update Environmental Switches
  if (level >= 2) {
    switchTimer += dt;
    if (switchTimer >= switchInterval) {
      switchTimer = 0;
      spawnSwitch();
    }
  }

  for (let i = switches.length - 1; i >= 0; i--) {
    const sw = switches[i];
    sw.y += sw.speed * dt;
    sw.pulsePhase += dt * 6;

    const hitX = sw.x + sw.radius > player.x && sw.x - sw.radius < player.x + player.width;
    const hitY = sw.y + sw.radius > player.y && sw.y - sw.radius < player.y + player.height;

    if (hitX && hitY) {
      envEffectTimer = 6;
      energy = Math.min(100, energy + 25);
      playSfx("switch");
      spawnCollectParticles(sw.x, sw.y, "#34d399");
      switches.splice(i, 1);
      updateGuideBanner();
      continue;
    }

    if (sw.y - sw.radius > canvas.height) {
      switches.splice(i, 1);
    }
  }

  // Update Collection Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha -= p.decay * dt;
    if (p.alpha <= 0) {
      particles.splice(i, 1);
    }
  }
}

function drawStarShape(star) {
  const pulse = 1 + Math.sin(star.pulsePhase) * 0.14;
  const outerRadius = star.radius * pulse;
  const innerRadius = outerRadius * 0.46;
  const spikes = 5;

  ctx.save();
  // Soft outer aura
  const auraGrad = ctx.createRadialGradient(star.x, star.y, 2, star.x, star.y, outerRadius * 1.9);
  auraGrad.addColorStop(0, star.glowColor);
  auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(star.x, star.y, outerRadius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Rotating 5-point star
  let rot = (Math.PI / 2) * 3 + star.rotation;
  const step = Math.PI / spikes;

  ctx.beginPath();
  ctx.moveTo(star.x + Math.cos(rot) * outerRadius, star.y + Math.sin(rot) * outerRadius);
  for (let i = 0; i < spikes; i++) {
    rot += step;
    ctx.lineTo(star.x + Math.cos(rot) * innerRadius, star.y + Math.sin(rot) * innerRadius);
    rot += step;
    ctx.lineTo(star.x + Math.cos(rot) * outerRadius, star.y + Math.sin(rot) * outerRadius);
  }
  ctx.closePath();
  ctx.fillStyle = star.color;
  ctx.shadowColor = star.glowColor;
  ctx.shadowBlur = 16;
  ctx.fill();

  // Bright white core
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(star.x, star.y, outerRadius * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSpaceBackground() {
  // Deep space gradient
  const spaceGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  spaceGrad.addColorStop(0, "#020617");
  spaceGrad.addColorStop(0.55, "#070b1e");
  spaceGrad.addColorStop(1, "#0b1128");
  ctx.fillStyle = spaceGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft glowing nebulae
  for (const neb of nebulae) {
    const grad = ctx.createRadialGradient(neb.x, neb.y, 10, neb.x, neb.y, neb.radius);
    grad.addColorStop(0, neb.color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(neb.x, neb.y, neb.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Twinkling stars
  for (const bg of bgStars) {
    const twinkle = 0.55 + 0.45 * Math.sin(bg.phase);
    ctx.globalAlpha = bg.alpha * twinkle;
    ctx.fillStyle = bg.color;
    ctx.beginPath();
    ctx.arc(bg.x, bg.y, bg.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Glowing planets
  for (const planet of planets) {
    ctx.save();
    ctx.shadowColor = planet.glow;
    ctx.shadowBlur = 24;

    const pGrad = ctx.createRadialGradient(
      planet.x - planet.radius * 0.3,
      planet.y - planet.radius * 0.3,
      planet.radius * 0.15,
      planet.x,
      planet.y,
      planet.radius
    );
    pGrad.addColorStop(0, planet.colorInner);
    pGrad.addColorStop(1, planet.colorOuter);

    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (planet.hasRing) {
      ctx.strokeStyle = planet.ringColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(planet.x, planet.y, planet.radius * 1.65, planet.radius * 0.38, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlayerSpaceship() {
  const cx = player.x + player.width / 2;
  const cy = player.y + player.height / 2;
  const flameFlicker = 6 + Math.random() * 5 + (Math.abs(player.vx) / player.maxSpeed) * 5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(player.tilt);

  // Dual thruster flames
  ctx.shadowColor = "rgba(250, 204, 21, 0.9)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.lineTo(-10, 10);
  ctx.lineTo(-13, 10 + flameFlicker);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(16, 10);
  ctx.lineTo(13, 10 + flameFlicker);
  ctx.closePath();
  ctx.fill();

  // Inner bright flame core
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(-13, 11, 2.2, 0, Math.PI * 2);
  ctx.arc(13, 11, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Swept wings
  ctx.shadowColor = "rgba(56, 189, 248, 0.65)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#0284c7";
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(34, 10);
  ctx.lineTo(18, 12);
  ctx.lineTo(-18, 12);
  ctx.lineTo(-34, 10);
  ctx.closePath();
  ctx.fill();

  // Main central fuselage
  const hullGrad = ctx.createLinearGradient(0, -18, 0, 12);
  hullGrad.addColorStop(0, "#e0f2fe");
  hullGrad.addColorStop(0.45, "#38bdf8");
  hullGrad.addColorStop(1, "#0369a1");
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(14, 10);
  ctx.lineTo(-14, 10);
  ctx.closePath();
  ctx.fill();

  // Glowing cockpit canopy
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#bae6fd";
  ctx.beginPath();
  ctx.ellipse(0, -2, 5.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wingtip lights
  ctx.shadowBlur = 6;
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(-32, 9, 2, 0, Math.PI * 2);
  ctx.arc(32, 9, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawObstacle(obs) {
  ctx.save();
  ctx.translate(obs.x, obs.y);
  ctx.rotate(obs.rotation);

  ctx.shadowColor = "rgba(239, 68, 68, 0.55)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 2;

  ctx.beginPath();
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const angle = (Math.PI * 2 * i) / sides;
    const r = obs.radius * (i % 2 === 0 ? 1 : 0.78);
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSwitch(sw) {
  const pulse = 1 + Math.sin(sw.pulsePhase) * 0.15;
  const r = sw.radius * pulse;

  ctx.save();
  ctx.shadowColor = "rgba(52, 211, 153, 0.85)";
  ctx.shadowBlur = 16;

  // Outer emerald ring
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Inner core
  ctx.fillStyle = "#a7f3d0";
  ctx.beginPath();
  ctx.arc(sw.x, sw.y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw() {
  drawSpaceBackground();

  // Subtle emerald energy tint when Environmental Switch is active
  if (envEffectTimer > 0) {
    ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Draw Environmental Switches
  for (const sw of switches) {
    drawSwitch(sw);
  }

  // Draw Collectible Stars
  for (const star of stars) {
    drawStarShape(star);
  }

  // Draw Obstacles (Asteroids)
  for (const obs of obstacles) {
    drawObstacle(obs);
  }

  // Draw Collection Particles
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw Player Spaceship
  drawPlayerSpaceship();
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
    if (e.key === "ArrowLeft") e.preventDefault();
    keys.left = true;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    if (e.key === "ArrowRight") e.preventDefault();
    keys.right = true;
  } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    if (e.key === "ArrowUp") e.preventDefault();
    keys.up = true;
  } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
    if (e.key === "ArrowDown") e.preventDefault();
    keys.down = true;
  } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    togglePause();
  } else if (e.key === "Enter" || e.key === " ") {
    if (currentState === GAME_STATE.START) {
      e.preventDefault();
      startGame();
    } else if (currentState === GAME_STATE.GAME_OVER) {
      e.preventDefault();
      restartCurrentLevel();
    } else if (currentState === GAME_STATE.LEVEL_COMPLETE) {
      e.preventDefault();
      nextLevel();
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = false;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = false;
  } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    keys.up = false;
  } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
    keys.down = false;
  }
});

// Prevent stuck keys if window loses focus
window.addEventListener("blur", () => {
  keys.left = false;
  keys.right = false;
  keys.up = false;
  keys.down = false;
});

startBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", togglePause);
pauseRestartBtn.addEventListener("click", restartCurrentLevel);
continueBtn.addEventListener("click", nextLevel);
restartBtn.addEventListener("click", restartCurrentLevel);
musicToggleBtn.addEventListener("click", toggleMusic);

// Start render loop
lastTime = performance.now();
requestAnimationFrame(gameLoop);
