/* ============================================================
   Joyeux Noël Louloute — Configuration facile
   ============================================================ */
// Optionnel : colle ici ta clé gratuite Web3Forms (https://web3forms.com)
// pour recevoir le menu de Louise directement par e-mail sans WhatsApp.
const WEB3FORMS_ACCESS_KEY = "";

const DEPARTURE_ISO = "2027-02-09T09:30:00+01:00";

const STORAGE_KEYS = {
  completed: "noel_louise_done_v1",
  menu: "noel_louise_menu_v1",
  packing: "noel_louise_pack_v1"
};

const CLUES = [
  {
    icon: "📵",
    title: "Déconnexion totale",
    text: "Zéro voisin, zéro télé, zéro Wi-Fi… juste la forêt, le silence de l'hiver et nous deux."
  },
  {
    icon: "🔥",
    title: "Chaleur & feu de bois",
    text: "Un vrai poêle à bois qui crépite, de grosses chaussettes et un dîner aux bougies loin de tout."
  },
  {
    icon: "🧭",
    title: "Escapade dès le matin",
    text: "À environ 1h de chez nous : on part le matin découvrir une jolie ville mystère avant de rejoindre les bois à 15h."
  },
  {
    icon: "📅",
    title: "Juste avant la Saint-Valentin",
    text: "Note bien la date : du mardi 9 au mercredi 10 février 2027. Et oui, tout est déjà réservé !"
  }
];

/* ============================================================
   Gestion des écrans
   ============================================================ */
const screens = {
  intro: document.getElementById("screen-intro"),
  game: document.getElementById("screen-game"),
  reveal: document.getElementById("screen-reveal")
};

let activeScreen = "intro";
let forestGame = null;
let countdownTimer = null;

function showScreen(name) {
  Object.keys(screens).forEach((key) => {
    const el = screens[key];
    if (key === name) {
      el.classList.add("screen--active");
    } else {
      el.classList.remove("screen--active");
    }
  });
  activeScreen = name;
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (name === "game") {
    if (!forestGame) {
      forestGame = new ForestGame("game-canvas", {
        onClueFound: handleClueFound,
        onProgress: updateLanternHud,
        onAllCluesFound: handleAllCluesFound,
        onReachCabin: handleReachCabin
      });
    }
    forestGame.resize();
    forestGame.start();
  } else if (forestGame) {
    forestGame.stop();
  }

  if (name === "reveal") {
    startCountdown();
  }
}

/* ============================================================
   Neige ambiante en arrière-plan
   ============================================================ */
function initAmbientSnow() {
  const canvas = document.getElementById("snow-bg");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let flakes = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.max(28, Math.min(72, Math.floor((width * height) / 19000)));
    flakes = Array.from({ length: targetCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + Math.random() * 2.1,
      vy: 0.25 + Math.random() * 0.55,
      vx: (Math.random() - 0.5) * 0.28,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.48
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < flakes.length; i += 1) {
      const f = flakes[i];
      if (!prefersReduced) {
        f.phase += 0.012;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * 0.22;
        if (f.y > height + 6) {
          f.y = -6;
          f.x = Math.random() * width;
        }
        if (f.x < -8) f.x = width + 8;
        if (f.x > width + 8) f.x = -8;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(226, 242, 255, " + f.alpha.toFixed(2) + ")";
      ctx.fill();
    }
    if (!prefersReduced) {
      requestAnimationFrame(draw);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  draw();
}

/* ============================================================
   Mini-jeu illustré : Le Sentier des Lanternes (0 % pixel-art)
   ============================================================ */
class ForestGame {
  constructor(canvasId, callbacks) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext("2d");
    this.cb = callbacks;

    this.running = false;
    this.paused = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    this.w = 700;
    this.h = 460;
    this.dpr = 1;

    this.fox = {
      x: 0.50,
      y: 0.84,
      vx: 0,
      vy: 0,
      facing: 1,
      bob: 0,
      moving: false
    };

    this.target = { x: 0.50, y: 0.84 };
    this.pointerActive = false;
    this.hasInteracted = false;
    this.ripples = [];
    this.pawprints = [];
    this.pawTimer = 0;
    this.particles = [];
    this.smoke = [];
    this.smokeTimer = 0;

    this.lanterns = [
      { x: 0.20, y: 0.71, found: false, pop: 0 },
      { x: 0.80, y: 0.67, found: false, pop: 0 },
      { x: 0.22, y: 0.35, found: false, pop: 0 },
      { x: 0.78, y: 0.33, found: false, pop: 0 }
    ];

    this.cabin = { x: 0.50, y: 0.21, revealed: false, alpha: 0, reached: false };
    this.finishTimer = 0;

    this.stars = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: 0.02 + Math.random() * 0.21,
      r: 0.7 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      speed: 1.1 + Math.random() * 1.6
    }));

    this.snowflakes = Array.from({ length: 32 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.1 + Math.random() * 1.9,
      vy: 0.028 + Math.random() * 0.04,
      vx: (Math.random() - 0.5) * 0.015,
      phase: Math.random() * Math.PI * 2
    }));

    // Arbres en bordure pour dégager toute la clairière et les 4 lanternes
    this.trees = [
      { x: 0.06, y: 0.22, s: 0.92 },
      { x: 0.14, y: 0.17, s: 0.78 },
      { x: 0.31, y: 0.16, s: 0.72 },
      { x: 0.69, y: 0.16, s: 0.74 },
      { x: 0.86, y: 0.18, s: 0.80 },
      { x: 0.95, y: 0.24, s: 0.94 },

      { x: 0.05, y: 0.43, s: 0.96 },
      { x: 0.95, y: 0.42, s: 0.98 },
      { x: 0.07, y: 0.58, s: 0.88 },
      { x: 0.93, y: 0.57, s: 0.88 },

      { x: 0.06, y: 0.86, s: 1.04 },
      { x: 0.14, y: 0.92, s: 0.92 },
      { x: 0.86, y: 0.92, s: 0.94 },
      { x: 0.95, y: 0.85, s: 1.06 }
    ].sort((a, b) => a.y - b.y);

    this.keys = new Set();
    this.bindEvents();
  }

  bindEvents() {
    const getNormPos = (evt) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = (evt.clientX - rect.left) / rect.width;
      const ny = (evt.clientY - rect.top) / rect.height;
      return {
        x: Math.max(0.08, Math.min(0.92, nx)),
        y: Math.max(0.20, Math.min(0.91, ny))
      };
    };

    const setTarget = (pt, showRipple) => {
      this.target.x = pt.x;
      this.target.y = pt.y;
      if (showRipple) {
        this.ripples.push({ x: pt.x, y: pt.y, age: 0 });
      }
      if (!this.hasInteracted) {
        this.hasInteracted = true;
        const hint = document.getElementById("game-hint-pill");
        if (hint) hint.classList.add("hint-pill--hidden");
      }
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.paused || this.cabin.reached) return;
      e.preventDefault();
      this.pointerActive = true;
      if (this.canvas.setPointerCapture) {
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      setTarget(getNormPos(e), true);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.pointerActive || this.paused || this.cabin.reached) return;
      e.preventDefault();
      setTarget(getNormPos(e), false);
    });

    const endPointer = () => {
      this.pointerActive = false;
    };
    this.canvas.addEventListener("pointerup", endPointer);
    this.canvas.addEventListener("pointercancel", endPointer);
    this.canvas.addEventListener("pointerleave", endPointer);

    window.addEventListener("keydown", (e) => {
      if (activeScreen !== "game" || this.paused) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "z", "q"].includes(k)) {
        e.preventDefault();
        this.keys.add(k);
        if (!this.hasInteracted) {
          this.hasInteracted = true;
          const hint = document.getElementById("game-hint-pill");
          if (hint) hint.classList.add("hint-pill--hidden");
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener("resize", () => {
      if (activeScreen === "game") {
        this.resize();
      }
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    const cssWidth = Math.max(280, Math.min(700, parent ? parent.clientWidth : window.innerWidth - 32));
    const isPortrait = window.innerWidth < 560;
    const cssHeight = Math.round(isPortrait ? Math.max(390, Math.min(460, cssWidth * 1.12)) : Math.max(410, cssWidth * 0.65));

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = cssWidth;
    this.h = cssHeight;
    this.canvas.style.width = cssWidth + "px";
    this.canvas.style.height = cssHeight + "px";
    this.canvas.width = Math.floor(cssWidth * this.dpr);
    this.canvas.height = Math.floor(cssHeight * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  reset() {
    this.fox = { x: 0.50, y: 0.84, vx: 0, vy: 0, facing: 1, bob: 0, moving: false };
    this.target = { x: 0.50, y: 0.84 };
    this.ripples = [];
    this.pawprints = [];
    this.particles = [];
    this.smoke = [];
    this.paused = false;
    this.cabin.revealed = false;
    this.cabin.alpha = 0;
    this.cabin.reached = false;
    this.finishTimer = 0;
    this.lanterns.forEach((l) => {
      l.found = false;
      l.pop = 0;
    });
    this.hasInteracted = false;
    const hint = document.getElementById("game-hint-pill");
    if (hint) hint.classList.remove("hint-pill--hidden");
    this.cb.onProgress(0, this.lanterns.length);
  }

  revealCabin() {
    if (!this.cabin.revealed) {
      this.cabin.revealed = true;
      this.spawnBurst(this.cabin.x, this.cabin.y, 26, "#fde68a");
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  spawnBurst(nx, ny, count, color) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 0.08 + Math.random() * 0.22;
      this.particles.push({
        x: nx,
        y: ny,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.05,
        r: 2 + Math.random() * 3.5,
        age: 0,
        maxAge: 0.75 + Math.random() * 0.55,
        color: color || (Math.random() > 0.35 ? "#fde68a" : "#bae6fd")
      });
    }
  }

  update(dt) {
    this.elapsed += dt;

    // Neige douce
    for (let i = 0; i < this.snowflakes.length; i += 1) {
      const sf = this.snowflakes[i];
      sf.phase += dt * 1.4;
      sf.y += sf.vy * dt;
      sf.x += (sf.vx + Math.sin(sf.phase) * 0.01) * dt;
      if (sf.y > 1.04) {
        sf.y = -0.04;
        sf.x = Math.random();
      }
      if (sf.x < -0.04) sf.x = 1.04;
      if (sf.x > 1.04) sf.x = -0.04;
    }

    // Ondes de clic
    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      this.ripples[i].age += dt;
      if (this.ripples[i].age > 0.65) this.ripples.splice(i, 1);
    }

    // Traces de pattes
    for (let i = this.pawprints.length - 1; i >= 0; i -= 1) {
      this.pawprints[i].age += dt;
      if (this.pawprints[i].age > 3.6) this.pawprints.splice(i, 1);
    }

    // Étincelles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.16 * dt;
      if (p.age >= p.maxAge) this.particles.splice(i, 1);
    }

    // Apparition de la cabane finale
    if (this.cabin.revealed && this.cabin.alpha < 1) {
      this.cabin.alpha = Math.min(1, this.cabin.alpha + dt * 1.25);
    }
    if (this.cabin.revealed) {
      this.smokeTimer += dt;
      if (this.smokeTimer > 0.34) {
        this.smokeTimer = 0;
        this.smoke.push({
          x: this.cabin.x + 0.032,
          y: this.cabin.y - 0.078,
          age: 0,
          maxAge: 2.6,
          drift: (Math.random() - 0.3) * 0.02
        });
      }
    }
    for (let i = this.smoke.length - 1; i >= 0; i -= 1) {
      const s = this.smoke[i];
      s.age += dt;
      s.y -= dt * 0.038;
      s.x += Math.sin(this.elapsed * 1.8 + i) * dt * 0.008 + s.drift * dt;
      if (s.age >= s.maxAge) this.smoke.splice(i, 1);
    }

    // Transition finale après avoir atteint le refuge
    if (this.cabin.reached) {
      this.finishTimer += dt;
      if (this.finishTimer > 1.15 && !this._finishFired) {
        this._finishFired = true;
        this.cb.onReachCabin();
      }
      return;
    }

    if (this.paused) return;

    // Clavier (flèches / WASD / ZQSD)
    let kx = 0;
    let ky = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a") || this.keys.has("q")) kx -= 1;
    if (this.keys.has("arrowright") || this.keys.has("d")) kx += 1;
    if (this.keys.has("arrowup") || this.keys.has("w") || this.keys.has("z")) ky -= 1;
    if (this.keys.has("arrowdown") || this.keys.has("s")) ky += 1;

    if (kx !== 0 || ky !== 0) {
      const mag = Math.hypot(kx, ky);
      this.target.x = Math.max(0.08, Math.min(0.92, this.fox.x + (kx / mag) * 0.14));
      this.target.y = Math.max(0.20, Math.min(0.91, this.fox.y + (ky / mag) * 0.14));
    }

    // Déplacement fluide vers la cible
    const dx = this.target.x - this.fox.x;
    const dy = this.target.y - this.fox.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.006) {
      const maxSpeed = 0.27;
      const desiredSpeed = Math.min(maxSpeed, dist * 3.8);
      const tx = (dx / dist) * desiredSpeed;
      const ty = (dy / dist) * desiredSpeed;
      this.fox.vx += (tx - this.fox.vx) * Math.min(1, dt * 10);
      this.fox.vy += (ty - this.fox.vy) * Math.min(1, dt * 10);
      this.fox.moving = true;
      if (Math.abs(this.fox.vx) > 0.015) {
        this.fox.facing = this.fox.vx > 0 ? 1 : -1;
      }
      this.fox.bob += dt * 12;
      this.pawTimer += dt;
      if (this.pawTimer > 0.18) {
        this.pawTimer = 0;
        this.pawprints.push({
          x: this.fox.x + (Math.random() - 0.5) * 0.012,
          y: this.fox.y + 0.022,
          age: 0,
          alt: this.pawprints.length % 2
        });
      }
    } else {
      this.fox.vx *= Math.max(0, 1 - dt * 12);
      this.fox.vy *= Math.max(0, 1 - dt * 12);
      this.fox.moving = false;
    }

    this.fox.x = Math.max(0.08, Math.min(0.92, this.fox.x + this.fox.vx * dt));
    this.fox.y = Math.max(0.20, Math.min(0.91, this.fox.y + this.fox.vy * dt));

    // Collision avec les 4 lanternes
    for (let i = 0; i < this.lanterns.length; i += 1) {
      const l = this.lanterns[i];
      if (l.found) continue;
      const dPx = Math.hypot((this.fox.x - l.x) * this.w, (this.fox.y - l.y) * this.h);
      if (dPx < Math.min(this.w, this.h) * 0.095) {
        l.found = true;
        this.pointerActive = false;
        this.keys.clear();
        this.spawnBurst(l.x, l.y, 20, "#fde68a");
        const count = this.lanterns.filter((item) => item.found).length;
        this.cb.onProgress(count, this.lanterns.length);
        this.paused = true;
        this.cb.onClueFound(i, count === this.lanterns.length);
        break;
      }
    }

    // Collision avec le refuge illuminé
    if (this.cabin.revealed && !this.cabin.reached && this.cabin.alpha > 0.6) {
      const dCab = Math.hypot((this.fox.x - this.cabin.x) * this.w, (this.fox.y - (this.cabin.y + 0.05)) * this.h);
      if (dCab < Math.min(this.w, this.h) * 0.12) {
        this.cabin.reached = true;
        this._finishFired = false;
        this.finishTimer = 0;
        this.pointerActive = false;
        this.keys.clear();
        this.spawnBurst(this.cabin.x, this.cabin.y, 38);
      }
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.clearRect(0, 0, w, h);

    // 1. Ciel nocturne hivernal
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.34);
    skyGrad.addColorStop(0, "#051020");
    skyGrad.addColorStop(0.55, "#0d2544");
    skyGrad.addColorStop(1, "#193b63");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h * 0.34);

    // Étoiles scintillantes
    for (let i = 0; i < this.stars.length; i += 1) {
      const st = this.stars[i];
      const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsed * st.speed + st.phase));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(235, 246, 255, " + alpha.toFixed(2) + ")";
      ctx.fill();
    }

    // Croissant de lune doux
    const moonX = w * 0.87;
    const moonY = h * 0.10;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 64);
    moonHalo.addColorStop(0, "rgba(224, 242, 254, 0.32)");
    moonHalo.addColorStop(1, "rgba(224, 242, 254, 0)");
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 64, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.fillStyle = "#f0f7ff";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#091b33";
    ctx.beginPath();
    ctx.arc(moonX - 7, moonY - 5, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Collines enneigées & clairière
    ctx.fillStyle = "#163556";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.quadraticCurveTo(w * 0.28, h * 0.19, w * 0.55, h * 0.24);
    ctx.quadraticCurveTo(w * 0.80, h * 0.29, w, h * 0.22);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    const snowGrad = ctx.createLinearGradient(0, h * 0.24, 0, h);
    snowGrad.addColorStop(0, "#cde1f4");
    snowGrad.addColorStop(0.22, "#dbeaf8");
    snowGrad.addColorStop(0.65, "#c5dcf1");
    snowGrad.addColorStop(1, "#a6c5e3");
    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.quadraticCurveTo(w * 0.26, h * 0.24, w * 0.50, h * 0.26);
    ctx.quadraticCurveTo(w * 0.78, h * 0.28, w, h * 0.25);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Légères vagues d'ombres bleutées sur la neige
    ctx.fillStyle = "rgba(38, 76, 120, 0.12)";
    ctx.beginPath();
    ctx.ellipse(w * 0.24, h * 0.56, w * 0.26, h * 0.08, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.78, h * 0.62, w * 0.22, h * 0.07, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // 3. Sentier discret reliant la clairière
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
    ctx.lineWidth = Math.max(18, w * 0.045);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.50, h * 0.90);
    ctx.quadraticCurveTo(w * 0.36, h * 0.78, w * 0.22, h * 0.70);
    ctx.quadraticCurveTo(w * 0.50, h * 0.55, w * 0.78, h * 0.66);
    ctx.moveTo(w * 0.50, h * 0.56);
    ctx.quadraticCurveTo(w * 0.30, h * 0.44, w * 0.23, h * 0.36);
    ctx.moveTo(w * 0.50, h * 0.56);
    ctx.quadraticCurveTo(w * 0.70, h * 0.44, w * 0.77, h * 0.35);
    ctx.stroke();

    // Chemin lumineux vers le refuge quand les 4 indices sont trouvés
    if (this.cabin.revealed) {
      ctx.save();
      ctx.globalAlpha = this.cabin.alpha;
      ctx.strokeStyle = "rgba(251, 191, 36, 0.42)";
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -this.elapsed * 18;
      ctx.beginPath();
      ctx.moveTo(this.fox.x * w, this.fox.y * h);
      ctx.quadraticCurveTo(w * 0.50, (this.fox.y + this.cabin.y) * 0.52 * h, this.cabin.x * w, (this.cabin.y + 0.06) * h);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4. Traces de pattes dans la neige
    for (let i = 0; i < this.pawprints.length; i += 1) {
      const pp = this.pawprints[i];
      const alpha = Math.max(0, 1 - pp.age / 3.6) * 0.42;
      ctx.fillStyle = "rgba(42, 75, 115, " + alpha.toFixed(2) + ")";
      ctx.beginPath();
      ctx.ellipse(pp.x * w + (pp.alt ? 4 : -4), pp.y * h, 3.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Ondes de clic sur la neige
    for (let i = 0; i < this.ripples.length; i += 1) {
      const rp = this.ripples[i];
      const prog = rp.age / 0.65;
      const alpha = (1 - prog) * 0.7;
      ctx.strokeStyle = "rgba(251, 191, 36, " + alpha.toFixed(2) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(rp.x * w, rp.y * h, 8 + prog * 28, 4 + prog * 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Éléments triés par profondeur (Y) : arbres, cabane, lanternes, renard
    const drawList = [];

    for (let i = 0; i < this.trees.length; i += 1) {
      const t = this.trees[i];
      drawList.push({ y: t.y, draw: () => this.drawPine(t.x * w, t.y * h, t.s * (Math.min(w, h) / 470)) });
    }

    if (this.cabin.revealed) {
      drawList.push({ y: this.cabin.y + 0.04, draw: () => this.drawCabin(this.cabin.x * w, this.cabin.y * h) });
    }

    for (let i = 0; i < this.lanterns.length; i += 1) {
      const l = this.lanterns[i];
      drawList.push({ y: l.y, draw: () => this.drawLantern(l, i) });
    }

    drawList.push({ y: this.fox.y, draw: () => this.drawFox(this.fox.x * w, this.fox.y * h) });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i += 1) {
      drawList[i].draw();
    }

    // 7. Particules d'or / étincelles
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const alpha = Math.max(0, 1 - p.age / p.maxAge);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 8. Flocons de neige au premier plan
    for (let i = 0; i < this.snowflakes.length; i += 1) {
      const sf = this.snowflakes[i];
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.beginPath();
      ctx.arc(sf.x * w, sf.y * h, sf.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. Léger vignettage nocturne pour l'ambiance cosy
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, "rgba(7, 20, 38, 0)");
    vig.addColorStop(1, "rgba(5, 14, 28, 0.36)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  drawPine(x, y, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Ombre douce au sol
    ctx.fillStyle = "rgba(18, 42, 74, 0.24)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tronc
    ctx.fillStyle = "#3b2c25";
    ctx.beginPath();
    ctx.roundRect(-5, 0, 10, 16, 3);
    ctx.fill();

    // 3 étages de sapin stylisés (illustrés, courbes douces)
    const layers = [
      { top: -32, base: 4, hw: 28, color: "#0f2e4d", snowColor: "#e6f2fc" },
      { top: -54, base: -16, hw: 23, color: "#153a5d", snowColor: "#edf5fd" },
      { top: -74, base: -36, hw: 16, color: "#1d4a72", snowColor: "#f5faff" }
    ];

    layers.forEach((L) => {
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(0, L.top);
      ctx.quadraticCurveTo(L.hw * 0.65, (L.top + L.base) * 0.55, L.hw, L.base);
      ctx.quadraticCurveTo(0, L.base + 7, -L.hw, L.base);
      ctx.quadraticCurveTo(-L.hw * 0.65, (L.top + L.base) * 0.55, 0, L.top);
      ctx.closePath();
      ctx.fill();

      // Calotte de neige sur le haut du feuillage
      ctx.fillStyle = L.snowColor;
      ctx.beginPath();
      ctx.moveTo(0, L.top);
      ctx.quadraticCurveTo(L.hw * 0.42, L.top + 11, L.hw * 0.62, L.top + 17);
      ctx.quadraticCurveTo(0, L.top + 22, -L.hw * 0.62, L.top + 17);
      ctx.quadraticCurveTo(-L.hw * 0.42, L.top + 11, 0, L.top);
      ctx.closePath();
      ctx.fill();
    });

    ctx.restore();
  }

  drawLantern(l, index) {
    const ctx = this.ctx;
    const x = l.x * this.w;
    const y = l.y * this.h;
    const pulse = 0.88 + 0.12 * Math.sin(this.elapsed * 3.4 + index * 1.7);

    ctx.save();
    ctx.translate(x, y);

    if (l.found) {
      // Petite lanterne apaisée / étoile posée sur la neige
      const halo = ctx.createRadialGradient(0, -10, 2, 0, -10, 24);
      halo.addColorStop(0, "rgba(186, 230, 253, 0.35)");
      halo.addColorStop(1, "rgba(186, 230, 253, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -10, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(42, 69, 102, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -18);
      ctx.stroke();

      ctx.fillStyle = "#bae6fd";
      ctx.beginPath();
      ctx.arc(0, -14, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Grand halo doré invitant
    const glowR = 54 * pulse;
    const halo = ctx.createRadialGradient(0, -12, 4, 0, -12, glowR);
    halo.addColorStop(0, "rgba(254, 240, 138, 0.72)");
    halo.addColorStop(0.42, "rgba(251, 191, 36, 0.30)");
    halo.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -12, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Ombre au sol
    ctx.fillStyle = "rgba(24, 50, 84, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 10, 16, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Poteau en bois + bras
    ctx.strokeStyle = "#3f2e22";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(-4, -28);
    ctx.quadraticCurveTo(-4, -34, 4, -34);
    ctx.lineTo(8, -32);
    ctx.stroke();

    // Petite oscillation de la lanterne suspendue
    const sway = Math.sin(this.elapsed * 2.5 + index) * 0.08;
    ctx.translate(8, -30);
    ctx.rotate(sway);

    // Chapeau métal
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(0, -1);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();

    // Verre lumineux
    ctx.fillStyle = "#fef3c7";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-6, 6, 12, 16, 3);
    ctx.fill();
    ctx.stroke();

    // Flamme intérieure
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.ellipse(0, 15, 2.8, 4.4 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-7, 21, 14, 3.5, 1.5);
    ctx.fill();

    ctx.restore();
  }

  drawCabin(x, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = this.cabin.alpha;
    ctx.translate(x, y);

    const pulse = 0.92 + 0.08 * Math.sin(this.elapsed * 3.0);

    // Halo doré magique autour du refuge secret
    const aura = ctx.createRadialGradient(0, -4, 10, 0, -4, 96 * pulse);
    aura.addColorStop(0, "rgba(254, 240, 138, 0.72)");
    aura.addColorStop(0.45, "rgba(251, 191, 36, 0.28)");
    aura.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -4, 96 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Fumée douce de la cheminée (en coordonnées relatives à la cabane)
    for (let i = 0; i < this.smoke.length; i += 1) {
      const s = this.smoke[i];
      const prog = s.age / s.maxAge;
      const sx = (s.x - this.cabin.x) * this.w;
      const sy = (s.y - this.cabin.y) * this.h;
      ctx.fillStyle = "rgba(235, 245, 255, " + ((1 - prog) * 0.45).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(sx, sy, 5 + prog * 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ombre sur la neige
    ctx.fillStyle = "rgba(18, 40, 70, 0.30)";
    ctx.beginPath();
    ctx.ellipse(0, 26, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corps du refuge symbolique (bois chaleureux)
    ctx.fillStyle = "#5c3d2e";
    ctx.strokeStyle = "#352117";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, -8, 68, 34, 4);
    ctx.fill();
    ctx.stroke();

    // Cheminée
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.roundRect(15, -38, 12, 24, 2);
    ctx.fill();

    // Toit pointu recouvert de neige
    ctx.fillStyle = "#1e3a5f";
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.lineTo(44, -4);
    ctx.lineTo(-44, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f1f7fd";
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.quadraticCurveTo(24, -22, 46, -5);
    ctx.quadraticCurveTo(38, 2, 28, -4);
    ctx.quadraticCurveTo(10, -14, 0, -24);
    ctx.quadraticCurveTo(-10, -14, -28, -4);
    ctx.quadraticCurveTo(-38, 2, -46, -5);
    ctx.quadraticCurveTo(-24, -22, 0, -44);
    ctx.closePath();
    ctx.fill();

    // Porte bois
    ctx.fillStyle = "#3b2316";
    ctx.beginPath();
    ctx.roundRect(-10, 6, 20, 20, [9, 9, 0, 0]);
    ctx.fill();

    // Fenêtre cintrée dorée (feu de bois intérieur)
    const winGlow = ctx.createRadialGradient(0, -12, 2, 0, -12, 22);
    winGlow.addColorStop(0, "rgba(255, 243, 196, 0.95)");
    winGlow.addColorStop(0.55, "rgba(251, 191, 36, 0.55)");
    winGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = winGlow;
    ctx.beginPath();
    ctx.arc(0, -12, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.arc(0, -14, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5c3d2e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7.5, -14);
    ctx.lineTo(7.5, -14);
    ctx.moveTo(0, -21.5);
    ctx.lineTo(0, -6.5);
    ctx.stroke();

    // Petite étiquette flottante
    ctx.font = "600 12px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fef3c7";
    ctx.fillText("Le refuge ✨", 0, -52 + Math.sin(this.elapsed * 3) * 2.5);

    ctx.restore();
  }

  drawFox(x, y) {
    const ctx = this.ctx;
    const bobOffset = this.fox.moving ? Math.abs(Math.sin(this.fox.bob)) * -5.5 : Math.sin(this.elapsed * 2.4) * -1.4;
    const tailWag = Math.sin(this.elapsed * (this.fox.moving ? 9 : 3.2)) * 0.14;

    ctx.save();
    ctx.translate(x, y);

    // Chaleur de la petite lanterne du renard sur la neige
    const foxGlow = ctx.createRadialGradient(this.fox.facing * 18, -6, 4, this.fox.facing * 18, -6, 62);
    foxGlow.addColorStop(0, "rgba(254, 240, 138, 0.34)");
    foxGlow.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = foxGlow;
    ctx.beginPath();
    ctx.arc(this.fox.facing * 18, -6, 62, 0, Math.PI * 2);
    ctx.fill();

    // Ombre douce au sol
    ctx.fillStyle = "rgba(18, 44, 78, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 10, 18, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bobOffset);
    ctx.scale(this.fox.facing, 1);

    // Queue touffue avec bout neige
    ctx.save();
    ctx.translate(-12, -1);
    ctx.rotate(-0.35 + tailWag);
    ctx.fillStyle = "#e06c33";
    ctx.beginPath();
    ctx.ellipse(-10, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4f9ff";
    ctx.beginPath();
    ctx.ellipse(-20, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Pattes
    ctx.fillStyle = "#2c2220";
    ctx.beginPath();
    ctx.roundRect(-10, 2, 5, 8, 2.5);
    ctx.roundRect(4, 2, 5, 8, 2.5);
    ctx.fill();

    // Corps arrondi
    ctx.fillStyle = "#eb783a";
    ctx.beginPath();
    ctx.ellipse(0, -3, 14, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Poitrail crème
    ctx.fillStyle = "#fff7ed";
    ctx.beginPath();
    ctx.ellipse(7, -1, 7, 7.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Petite écharpe bleu glacier
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(-5, -13, 18, 6, 3);
    ctx.fill();
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.roundRect(-11, -11, 8, 5, 2.5);
    ctx.fill();

    // Tête mignonne
    ctx.save();
    ctx.translate(6, -18);

    // Oreilles
    ctx.fillStyle = "#e06c33";
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.lineTo(-10, -17);
    ctx.lineTo(-1, -9);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(8, -18);
    ctx.lineTo(10, -5);
    ctx.closePath();
    ctx.fill();

    // Intérieur oreilles
    ctx.fillStyle = "#fff7ed";
    ctx.beginPath();
    ctx.moveTo(-6, -7);
    ctx.lineTo(-8, -13);
    ctx.lineTo(-3, -9);
    ctx.closePath();
    ctx.fill();

    // Visage
    ctx.fillStyle = "#f28344";
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Joues blanches
    ctx.fillStyle = "#fff7ed";
    ctx.beginPath();
    ctx.ellipse(4.5, 4, 8.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Œil & museau
    ctx.fillStyle = "#172030";
    ctx.beginPath();
    ctx.arc(4, -1.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(4.7, -2.2, 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#172030";
    ctx.beginPath();
    ctx.ellipse(12.2, 2.5, 2.4, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Petite lanterne dorée flottant devant le renard
    const lx = 22;
    const ly = -12 + Math.sin(this.elapsed * 4) * 1.8;
    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.arc(lx, ly, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

/* ============================================================
   Interactions du jeu & modale d'indices
   ============================================================ */
let pendingCabinReveal = false;

function updateLanternHud(foundCount, total) {
  const pips = document.querySelectorAll(".lantern-pip");
  pips.forEach((pip, idx) => {
    pip.classList.toggle("lantern-pip--lit", idx < foundCount);
  });
  const countEl = document.getElementById("lantern-count");
  if (countEl) countEl.textContent = foundCount + " / " + total;
}

function handleClueFound(index, isLast) {
  const clue = CLUES[index];
  if (!clue) return;
  pendingCabinReveal = isLast;

  document.getElementById("clue-badge").textContent = "Indice " + (index + 1) + " / " + CLUES.length;
  document.getElementById("clue-icon").textContent = clue.icon;
  document.getElementById("clue-title").textContent = clue.title;
  document.getElementById("clue-text").textContent = clue.text;

  const btn = document.getElementById("btn-close-clue");
  btn.textContent = isLast ? "Découvrir le refuge ✨" : "Continuer la balade";

  document.getElementById("clue-modal").hidden = false;
}

function handleAllCluesFound() {
  const prompt = document.getElementById("game-prompt");
  if (prompt) {
    prompt.textContent = "Un refuge vient de s'illuminer au fond des bois… approche-toi !";
    prompt.classList.add("game-prompt--finale");
  }
}

function handleReachCabin() {
  try {
    localStorage.setItem(STORAGE_KEYS.completed, "1");
  } catch (_) { /* ignore */ }
  showScreen("reveal");
}

function initGameControls() {
  document.getElementById("btn-start-game").addEventListener("click", () => {
    showScreen("game");
  });

  document.getElementById("btn-skip-returned").addEventListener("click", () => {
    showScreen("reveal");
  });

  document.getElementById("btn-skip-game").addEventListener("click", () => {
    handleReachCabin();
  });

  document.getElementById("btn-close-clue").addEventListener("click", () => {
    document.getElementById("clue-modal").hidden = true;
    if (forestGame) {
      forestGame.paused = false;
      if (pendingCabinReveal) {
        pendingCabinReveal = false;
        forestGame.revealCabin();
        handleAllCluesFound();
      }
    }
  });

  document.getElementById("btn-replay-game").addEventListener("click", () => {
    const prompt = document.getElementById("game-prompt");
    if (prompt) {
      prompt.textContent = "Approche le renard d'une lanterne dorée pour révéler son indice…";
      prompt.classList.remove("game-prompt--finale");
    }
    if (forestGame) forestGame.reset();
    showScreen("game");
  });

  // Si elle revient plus tard après avoir fini le jeu
  try {
    if (localStorage.getItem(STORAGE_KEYS.completed) === "1") {
      document.getElementById("btn-skip-returned").hidden = false;
    }
  } catch (_) { /* ignore */ }
}

/* ============================================================
   Compte à rebours vers le 9 février 2027 à 09h30
   ============================================================ */
function startCountdown() {
  const targetMs = new Date(DEPARTURE_ISO).getTime();
  const dEl = document.getElementById("cd-days");
  const hEl = document.getElementById("cd-hours");
  const mEl = document.getElementById("cd-minutes");
  const sEl = document.getElementById("cd-seconds");
  const capEl = document.getElementById("countdown-caption");

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function update() {
    const diff = targetMs - Date.now();
    if (diff <= 0) {
      dEl.textContent = "00";
      hEl.textContent = "00";
      mEl.textContent = "00";
      sEl.textContent = "00";
      if (capEl) capEl.textContent = "C'est le grand jour… bonne escapade tous les deux ✨";
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      return;
    }

    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;

    dEl.textContent = String(days);
    hEl.textContent = pad(hours);
    mEl.textContent = pad(minutes);
    sEl.textContent = pad(seconds);
  }

  update();
  if (!countdownTimer) {
    countdownTimer = setInterval(update, 1000);
  }
}

/* ============================================================
   Menu interactif (localStorage + Web3Forms optionnel + WhatsApp)
   ============================================================ */
function formatMenuText(data) {
  const lines = [
    "Coucou Ivan ! Voici ma commande pour notre dîner au coin du feu :",
    "",
    "• Plat principal : " + data.dish
  ];
  if (data.drinks.length > 0) {
    lines.push("• Apéro & boissons : " + data.drinks.join(", "));
  }
  if (data.desserts.length > 0) {
    lines.push("• Touche sucrée : " + data.desserts.join(", "));
  }
  if (data.note) {
    lines.push("• Petit mot : " + data.note);
  }
  lines.push("", "Hâte d'y être ❤️ — Louloute");
  return lines.join("\n");
}

function initMenu() {
  const form = document.getElementById("menu-form");
  const customWrap = document.getElementById("custom-dish-wrap");
  const customInput = document.getElementById("custom-dish");
  const noteInput = document.getElementById("menu-note");
  const errorEl = document.getElementById("menu-error");
  const receipt = document.getElementById("menu-receipt");
  const receiptStatus = document.getElementById("receipt-status");
  const receiptDetails = document.getElementById("receipt-details");
  const receiptHint = document.getElementById("receipt-hint");
  const waBtn = document.getElementById("btn-whatsapp");
  const copyBtn = document.getElementById("btn-copy-menu");
  const editBtn = document.getElementById("btn-edit-menu");
  const submitBtn = document.getElementById("btn-submit-menu");

  let lastSummaryText = "";

  function syncCustomVisibility() {
    const selected = form.querySelector('input[name="dish"]:checked');
    const isCustom = selected && selected.value === "__custom__";
    customWrap.hidden = !isCustom;
    if (isCustom && activeScreen === "reveal") {
      setTimeout(() => customInput.focus(), 60);
    }
  }

  form.querySelectorAll('input[name="dish"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      errorEl.hidden = true;
      syncCustomVisibility();
    });
  });

  function hydrateForm(data) {
    const standardValues = ["Raclette à la bougie", "Fondue savoyarde", "Pâtes au saumon"];
    if (standardValues.includes(data.dish)) {
      const radio = form.querySelector('input[name="dish"][value="' + data.dish + '"]');
      if (radio) radio.checked = true;
      customInput.value = "";
    } else if (data.dish) {
      const customRadio = form.querySelector('input[name="dish"][value="__custom__"]');
      if (customRadio) customRadio.checked = true;
      customInput.value = data.dish;
    }
    syncCustomVisibility();

    form.querySelectorAll('input[name="drinks"]').forEach((cb) => {
      cb.checked = Array.isArray(data.drinks) && data.drinks.includes(cb.value);
    });
    form.querySelectorAll('input[name="desserts"]').forEach((cb) => {
      cb.checked = Array.isArray(data.desserts) && data.desserts.includes(cb.value);
    });
    noteInput.value = data.note || "";
  }

  function renderReceipt(data, statusLabel, hintText, isWarn) {
    receiptDetails.innerHTML = "";
    const rows = [
      ["Plat", data.dish],
      ["Apéro & boissons", data.drinks.length ? data.drinks.join(", ") : "Surprise d'Ivan"],
      ["Touche sucrée", data.desserts.length ? data.desserts.join(", ") : "Sans dessert / surprise"]
    ];
    if (data.note) {
      rows.push(["Petit mot", data.note]);
    }
    rows.forEach(([label, val]) => {
      const row = document.createElement("div");
      row.className = "receipt-row";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = val;
      row.appendChild(dt);
      row.appendChild(dd);
      receiptDetails.appendChild(row);
    });

    receiptStatus.textContent = statusLabel;
    receiptStatus.classList.toggle("receipt-status--warn", Boolean(isWarn));
    receiptHint.textContent = hintText;

    lastSummaryText = formatMenuText(data);
    waBtn.href = "https://wa.me/?text=" + encodeURIComponent(lastSummaryText);

    form.hidden = true;
    receipt.hidden = false;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.hidden = true;

    const selected = form.querySelector('input[name="dish"]:checked');
    if (!selected) {
      errorEl.textContent = "Choisis un plat principal pour continuer ✨";
      errorEl.hidden = false;
      return;
    }

    let dish = selected.value;
    if (dish === "__custom__") {
      dish = customInput.value.trim();
      if (!dish) {
        errorEl.textContent = "Écris ton envie perso dans la case juste au-dessus 😊";
        errorEl.hidden = false;
        customInput.focus();
        return;
      }
    }

    const drinks = Array.from(form.querySelectorAll('input[name="drinks"]:checked')).map((el) => el.value);
    const desserts = Array.from(form.querySelectorAll('input[name="desserts"]:checked')).map((el) => el.value);
    const note = noteInput.value.trim();

    const data = {
      dish,
      drinks,
      desserts,
      note,
      savedAt: new Date().toISOString()
    };

    try {
      localStorage.setItem(STORAGE_KEYS.menu, JSON.stringify(data));
    } catch (_) { /* ignore */ }

    const key = (WEB3FORMS_ACCESS_KEY || "").trim();
    if (key) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Envoi en cours…";
      try {
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            access_key: key,
            subject: "Menu choisi par Louise (9-10 février)",
            from_name: "Site Noël Louloute",
            plat_principal: data.dish,
            apero_et_boissons: data.drinks.join(", ") || "Aucun choix précis",
            touche_sucree: data.desserts.join(", ") || "Aucun choix précis",
            petit_mot: data.note || "—"
          })
        });
        const json = await res.json();
        if (res.ok && json.success) {
          renderReceipt(
            data,
            "Envoyé à Ivan ✓",
            "Ta commande a bien été transmise à Ivan ! Tu peux aussi lui envoyer sur WhatsApp ou la modifier quand tu veux.",
            false
          );
        } else {
          throw new Error("submit failed");
        }
      } catch (_) {
        renderReceipt(
          data,
          "Enregistré ici ✓",
          "L'envoi automatique n'a pas pu aboutir : envoie ta commande à Ivan en un clic via WhatsApp ou copie-la juste en dessous !",
          true
        );
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Valider mon menu ✨";
      }
    } else {
      renderReceipt(
        data,
        "Enregistré ici ✓",
        "Ton menu est bien sauvegardé sur cet appareil ! Clique sur le bouton ci-dessous pour le partager à Ivan.",
        false
      );
    }
  });

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastSummaryText);
      copyBtn.textContent = "Copié ! ✓";
      setTimeout(() => { copyBtn.textContent = "Copier ma commande"; }, 2200);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = lastSummaryText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      copyBtn.textContent = "Copié ! ✓";
      setTimeout(() => { copyBtn.textContent = "Copier ma commande"; }, 2200);
    }
  });

  editBtn.addEventListener("click", () => {
    receipt.hidden = true;
    form.hidden = false;
  });

  // Restauration d'une commande précédente si existante
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.menu);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && saved.dish) {
        hydrateForm(saved);
        renderReceipt(
          saved,
          "Enregistré ici ✓",
          "Voici ta dernière commande sauvegardée. Tu peux la modifier ou la renvoyer à Ivan quand tu veux !",
          false
        );
      }
    }
  } catch (_) { /* ignore */ }
}

/* ============================================================
   Mini-Valise Mystère (sauvegardée en localStorage)
   ============================================================ */
function initPackingList() {
  const inputs = document.querySelectorAll('#packing-list input[type="checkbox"]');
  let state = {};
  try {
    state = JSON.parse(localStorage.getItem(STORAGE_KEYS.packing) || "{}") || {};
  } catch (_) {
    state = {};
  }

  inputs.forEach((input) => {
    const key = input.getAttribute("data-pack");
    if (key && typeof state[key] === "boolean") {
      input.checked = state[key];
    }
    input.addEventListener("change", () => {
      if (!key) return;
      state[key] = input.checked;
      try {
        localStorage.setItem(STORAGE_KEYS.packing, JSON.stringify(state));
      } catch (_) { /* ignore */ }
    });
  });
}

/* ============================================================
   Initialisation
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  initAmbientSnow();
  initGameControls();
  initMenu();
  initPackingList();
});
