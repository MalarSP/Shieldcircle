const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const blockedEl = document.getElementById("blocked");
const waveEl = document.getElementById("wave");
const livesEl = document.getElementById("lives");
const timerEl = document.getElementById("timer");
const levelProgressTextEl = document.getElementById("levelProgressText");
const levelLabelEl = document.getElementById("levelLabel");
const levelProgressBarEl = document.getElementById("levelProgressBar");
const finalScoreEl = document.getElementById("finalScore");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const levelCompleteOverlay = document.getElementById("levelCompleteOverlay");
const levelCompleteTitleEl = document.getElementById("levelCompleteTitle");
const levelCompleteMsgEl = document.getElementById("levelCompleteMsg");
const victoryRestartBtn = document.getElementById("victoryRestartBtn");
const pauseOverlay = document.getElementById("pauseOverlay");
const resumeBtn = document.getElementById("resumeBtn");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

const CENTER_X = canvas.width / 2;
const CENTER_Y = canvas.height / 2;
const CORE_RADIUS = 24;
const SHIELD_RADIUS = 64;
const SHIELD_ARC = Math.PI * 0.48; // ~86 degrees

const BLOCKS_PER_LEVEL = 10;

let isRunning = false;
let isPaused = false;
let soundEnabled = true;
let score = 0;
let blockedCount = 0;
let lives = 5;
let wave = 1;
let shieldAngle = 0;
let projectiles = [];
let particles = [];
let shockwaves = [];
let obstacles = [];
let spawnTimer = 0;
let elapsedTime = 0;
let patternIndex = 0;
let lastTime = 0;

const keys = {
  left: false,
  right: false,
};

function resetGame() {
  score = 0;
  blockedCount = 0;
  lives = 5;
  wave = 1;
  shieldAngle = 0;
  projectiles = [];
  particles = [];
  shockwaves = [];
  obstacles = createLevelObstacles(1);
  spawnTimer = 0;
  elapsedTime = 0;
  patternIndex = 0;
  updateHUD();
}

function createLevelObstacles(level) {
  const obs = [];
  if (level === 1) {
    const dist = 165;
    const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const a of angles) {
      obs.push({
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        radius: 14,
        moving: false,
      });
    }
  } else if (level === 2) {
    const dist = 155;
    const angles = [0, Math.PI];
    for (const a of angles) {
      obs.push({
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        angle: a,
        dist,
        speed: 1.4,
        radius: 15,
        moving: true,
      });
    }
  } else if (level === 3) {
    const dist = 150;
    const angles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
    for (const a of angles) {
      obs.push({
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        angle: a,
        dist,
        speed: 1.7,
        radius: 15,
        moving: true,
      });
    }
  } else if (level === 4) {
    const dist = 155;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      obs.push({
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        angle: a,
        dist,
        speed: 1.3,
        radius: 16,
        moving: true,
        shape: "hex",
      });
    }
  } else if (level >= 5) {
    const dist = 165;
    const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const a of angles) {
      obs.push({
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        angle: a,
        dist,
        radius: 22,
        moving: false,
        shape: "mirror",
      });
    }
  }
  return obs;
}

function updateHUD() {
  scoreEl.textContent = score;
  blockedEl.textContent = blockedCount;
  waveEl.textContent = wave;
  livesEl.textContent = lives;

  const progress = blockedCount % BLOCKS_PER_LEVEL;
  const percent = (progress / BLOCKS_PER_LEVEL) * 100;
  levelLabelEl.textContent = `Level ${wave} / 5`;
  levelProgressTextEl.textContent = `${progress} / ${BLOCKS_PER_LEVEL}`;
  levelProgressBarEl.style.width = `${percent}%`;

  const totalSeconds = Math.floor(elapsedTime);
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  timerEl.textContent = `${mins}:${secs}`;
}

let audioCtx = null;

function playSound(freq, duration = 0.08, type = "sine") {
  if (!soundEnabled) return;
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function togglePause() {
  if (!isRunning && !isPaused) return;
  isPaused = !isPaused;
  if (isPaused) {
    isRunning = false;
    pauseOverlay.classList.remove("hidden");
  } else {
    pauseOverlay.classList.add("hidden");
    isRunning = true;
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  if (soundEnabled) playSound(520, 0.06);
}
function normalizeAngle(angle) {
  while (angle <= -Math.PI) angle += Math.PI * 2;
  while (angle > Math.PI) angle -= Math.PI * 2;
  return angle;
}

function spawnSingleProjectile(angle, reinforced = false) {
  const spawnDist = Math.max(canvas.width, canvas.height) * 0.55;
  const x = CENTER_X + Math.cos(angle) * spawnDist;
  const y = CENTER_Y + Math.sin(angle) * spawnDist;

  const speed = (reinforced ? 95 : 110) + wave * 18 + Math.random() * 40;
  const vx = -Math.cos(angle) * speed;
  const vy = -Math.sin(angle) * speed;

  projectiles.push({
    x,
    y,
    vx,
    vy,
    radius: reinforced ? 10 : 7,
    hp: reinforced ? 2 : 1,
    reinforced,
    angleFromCenter: angle,
    color: reinforced ? "#f59e0b" : "#f43f5e",
    trail: [],
  });
}

function spawnProjectile() {
  if (wave === 1) {
    // Simple cardinal pattern for Level 1
    const level1Angles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
    const angle = level1Angles[patternIndex % level1Angles.length];
    patternIndex += 1;
    spawnSingleProjectile(angle);
  } else if (wave === 2) {
    // Level 2: dual targets from offset angles
    const baseAngle = Math.random() * Math.PI * 2;
    spawnSingleProjectile(baseAngle);
    spawnSingleProjectile(baseAngle + Math.PI * 0.75);
  } else if (wave === 3) {
    // Level 3: triple targets from three directions
    const baseAngle = Math.random() * Math.PI * 2;
    spawnSingleProjectile(baseAngle);
    spawnSingleProjectile(baseAngle + (Math.PI * 2) / 3);
    spawnSingleProjectile(baseAngle + (Math.PI * 4) / 3);
  } else if (wave === 4) {
    // Level 4: triple targets with reinforced projectiles
    const baseAngle = Math.random() * Math.PI * 2;
    spawnSingleProjectile(baseAngle, true);
    spawnSingleProjectile(baseAngle + (Math.PI * 2) / 3, false);
    spawnSingleProjectile(baseAngle + (Math.PI * 4) / 3, Math.random() < 0.5);
  } else {
    // Level 5+: four simultaneous targets
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      spawnSingleProjectile(baseAngle + (i * Math.PI) / 2, i % 2 === 0);
    }
  }
}

function createParticles(x, y, color, count = 10) {
  shockwaves.push({
    x,
    y,
    radius: 6,
    maxRadius: 34,
    life: 0.28,
    maxLife: 0.28,
    color,
  });
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      radius: 2 + Math.random() * 2.5,
      color,
    });
  }
}

function update(dt) {
  elapsedTime += dt;
  const totalSeconds = Math.floor(elapsedTime);
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  timerEl.textContent = `${mins}:${secs}`;

  // Keyboard rotation
  const rotateSpeed = 4.2;
  if (keys.left) shieldAngle -= rotateSpeed * dt;
  if (keys.right) shieldAngle += rotateSpeed * dt;
  shieldAngle = normalizeAngle(shieldAngle);

  // Update moving hazards
  for (const obs of obstacles) {
    if (obs.moving) {
      obs.angle += obs.speed * dt;
      obs.x = CENTER_X + Math.cos(obs.angle) * obs.dist;
      obs.y = CENTER_Y + Math.sin(obs.angle) * obs.dist;
    }
  }

  // Spawn projectiles
  const spawnInterval = Math.max(0.35, 1.3 - wave * 0.09);
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    spawnTimer = 0;
    spawnProjectile();
  }

  // Update projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 8) p.trail.shift();
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const dx = p.x - CENTER_X;
    const dy = p.y - CENTER_Y;
    const dist = Math.hypot(dx, dy);

    // Check obstacle collision
    let hitObstacle = false;
    for (const obs of obstacles) {
      if (Math.hypot(p.x - obs.x, p.y - obs.y) <= p.radius + obs.radius) {
        if (obs.shape === "mirror") {
          // Reflect projectile velocity off the mirror obstacle
          p.vx = -p.vx;
          p.vy = -p.vy;
          p.x += p.vx * dt * 2;
          p.y += p.vy * dt * 2;
          createParticles(p.x, p.y, "#a5f3fc", 6);
        } else {
          createParticles(p.x, p.y, "#94a3b8", 8);
          projectiles.splice(i, 1);
          hitObstacle = true;
        }
        break;
      }
    }
    if (hitObstacle) continue;

    // Check shield collision
    if (dist <= SHIELD_RADIUS + p.radius && dist >= SHIELD_RADIUS - p.radius - 6) {
      const projAngle = Math.atan2(dy, dx);
      const diff = Math.abs(normalizeAngle(projAngle - shieldAngle));
      if (diff <= SHIELD_ARC / 2) {
        p.hp -= 1;
        if (p.hp > 0) {
          // Reinforced target: push back slightly and require a second block
          p.x -= p.vx * 0.25;
          p.y -= p.vy * 0.25;
          p.color = "#fb7185";
          createParticles(p.x, p.y, "#f59e0b", 8);
          continue;
        }
        score += p.reinforced ? 20 : 10;
        blockedCount += 1;
        playSound(620, 0.07, "triangle");
        const nextWave = Math.floor(blockedCount / BLOCKS_PER_LEVEL) + 1;
        updateHUD();
        createParticles(p.x, p.y, "#38bdf8", 12);
        projectiles.splice(i, 1);

        if (nextWave > wave) {
          handleLevelComplete(wave, nextWave);
          return;
        }
        continue;
      }
    }

    // Check core collision
    if (dist <= CORE_RADIUS + p.radius) {
      lives -= 1;
      playSound(180, 0.16, "sawtooth");
      updateHUD();
      createParticles(p.x, p.y, "#f43f5e", 16);
      projectiles.splice(i, 1);

      if (lives <= 0) {
        endGame();
        return;
      }
    }
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) {
      particles.splice(i, 1);
    }
  }

  // Update shockwaves
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    const progress = 1 - Math.max(0, sw.life / sw.maxLife);
    sw.radius = 6 + (sw.maxRadius - 6) * progress;
    if (sw.life <= 0) {
      shockwaves.splice(i, 1);
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle orbit ring
  ctx.beginPath();
  ctx.arc(CENTER_X, CENTER_Y, SHIELD_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glowing central core
  ctx.save();
  const coreGradient = ctx.createRadialGradient(
    CENTER_X,
    CENTER_Y,
    4,
    CENTER_X,
    CENTER_Y,
    CORE_RADIUS
  );
  coreGradient.addColorStop(0, "#e0f2fe");
  coreGradient.addColorStop(0.55, "#38bdf8");
  coreGradient.addColorStop(1, "#0284c7");

  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(CENTER_X, CENTER_Y, CORE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = coreGradient;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#bae6fd";
  ctx.stroke();
  ctx.restore();

  // Rotating shield arc
  ctx.save();
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(
    CENTER_X,
    CENTER_Y,
    SHIELD_RADIUS,
    shieldAngle - SHIELD_ARC / 2,
    shieldAngle + SHIELD_ARC / 2
  );
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(
    CENTER_X,
    CENTER_Y,
    SHIELD_RADIUS,
    shieldAngle - SHIELD_ARC / 2,
    shieldAngle + SHIELD_ARC / 2
  );
  ctx.strokeStyle = "#e0f2fe";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();

  // Obstacles (circular, hexagonal, or mirror maze)
  for (const obs of obstacles) {
    ctx.beginPath();
    if (obs.shape === "mirror") {
      const tangent = obs.angle + Math.PI / 2;
      const halfLen = obs.radius;
      ctx.moveTo(obs.x - Math.cos(tangent) * halfLen, obs.y - Math.sin(tangent) * halfLen);
      ctx.lineTo(obs.x + Math.cos(tangent) * halfLen, obs.y + Math.sin(tangent) * halfLen);
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#a5f3fc";
      ctx.stroke();
      continue;
    } else if (obs.shape === "hex") {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const hx = obs.x + Math.cos(a) * obs.radius;
        const hy = obs.y + Math.sin(a) * obs.radius;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
    } else {
      ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
    }
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = obs.shape === "hex" ? "#f59e0b" : "#64748b";
    ctx.stroke();
  }

  // Projectiles with glowing trails
  for (const p of projectiles) {
    for (let t = 0; t < p.trail.length; t++) {
      const tp = p.trail[t];
      const alpha = ((t + 1) / p.trail.length) * 0.45;
      const r = p.radius * ((t + 1) / p.trail.length) * 0.85;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.restore();
  }

  // Shockwaves
  for (const sw of shockwaves) {
    ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Particles
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
    ctx.fillStyle = pt.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function gameLoop(timestamp) {
  if (!isRunning) return;
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
  lastTime = timestamp;

  update(dt);
  draw();

  if (isRunning) {
    requestAnimationFrame(gameLoop);
  }
}

function handleLevelComplete(completedLevel, nextLevel) {
  isRunning = false;
  projectiles = [];
  levelCompleteOverlay.classList.remove("hidden");

  if (completedLevel >= 5) {
    // Victory fanfare
    [523, 659, 784, 1046].forEach((freq, idx) => {
      setTimeout(() => playSound(freq, 0.16, "triangle"), idx * 110);
    });
    levelCompleteTitleEl.textContent = "Level 5 Completed!";
    levelCompleteMsgEl.textContent = `You completed all 5 levels! Final Score: ${score}`;
    victoryRestartBtn.classList.remove("hidden");
    return;
  }

  // Level completion chime
  playSound(523, 0.1, "triangle");
  setTimeout(() => playSound(659, 0.14, "triangle"), 100);

  victoryRestartBtn.classList.add("hidden");
  levelCompleteTitleEl.textContent = `Level ${completedLevel} Completed!`;
  levelCompleteMsgEl.textContent = `Advancing to Level ${nextLevel}...`;

  setTimeout(() => {
    wave = nextLevel;
    obstacles = createLevelObstacles(wave);
    updateHUD();
    levelCompleteOverlay.classList.add("hidden");
    isRunning = true;
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }, 1800);
}

function retryLevel() {
  lives = 5;
  blockedCount = (wave - 1) * BLOCKS_PER_LEVEL;
  projectiles = [];
  particles = [];
  shockwaves = [];
  obstacles = createLevelObstacles(wave);
  spawnTimer = 0;
  patternIndex = 0;
  isPaused = false;
  updateHUD();
  gameOverOverlay.classList.add("hidden");
  pauseOverlay.classList.add("hidden");
  isRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function startGame() {
  resetGame();
  isPaused = false;
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  levelCompleteOverlay.classList.add("hidden");
  pauseOverlay.classList.add("hidden");
  isRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function endGame() {
  isRunning = false;
  finalScoreEl.textContent = score;
  gameOverOverlay.classList.remove("hidden");
}

// Mouse / touch aiming
function aimAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (clientX - rect.left) * scaleX;
  const y = (clientY - rect.top) * scaleY;
  shieldAngle = Math.atan2(y - CENTER_Y, x - CENTER_X);
}

canvas.addEventListener("mousemove", (e) => {
  if (isRunning) aimAt(e.clientX, e.clientY);
});

canvas.addEventListener("touchstart", (e) => {
  if (isRunning && e.touches.length > 0) {
    e.preventDefault();
    aimAt(e.touches[0].clientX, e.touches[0].clientY);
  }
}, { passive: false });

canvas.addEventListener("touchmove", (e) => {
  if (isRunning && e.touches.length > 0) {
    e.preventDefault();
    aimAt(e.touches[0].clientX, e.touches[0].clientY);
  }
}, { passive: false });

// Keyboard controls
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
  if (e.key === "p" || e.key === "P" || e.key === " ") {
    e.preventDefault();
    togglePause();
  }
  if (e.key === "r" || e.key === "R") startGame();
  if (e.key === "m" || e.key === "M") toggleSound();
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
});

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", retryLevel);
victoryRestartBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", togglePause);

// Initial draw
draw();
