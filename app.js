/* ============================================================
   Joyeux Noël Louloute — Configuration facile
   ============================================================ */
// Clé gratuite Web3Forms (https://web3forms.com)
// pour recevoir le menu de Louise directement par e-mail.
const WEB3FORMS_ACCESS_KEY = "6ef8a2a8-1e75-4180-93b0-364dd21409d7";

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
let transitionTimer = null;

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function showScreen(name, options) {
  const opts = options || {};
  const prevName = activeScreen;
  const prevEl = screens[prevName];
  const nextEl = screens[name];
  if (!nextEl) return;

  if (transitionTimer) {
    clearTimeout(transitionTimer);
    transitionTimer = null;
  }

  const commitSwitch = () => {
    Object.keys(screens).forEach((key) => {
      const el = screens[key];
      el.classList.remove("screen--zoom-out", "screen--zoom-in");
      if (key === name) {
        el.classList.add("screen--active");
      } else {
        el.classList.remove("screen--active");
      }
    });

    if (opts.zoomIn && !prefersReducedMotion()) {
      void nextEl.offsetWidth;
      nextEl.classList.add("screen--zoom-in");
    }

    activeScreen = name;
    window.scrollTo({ top: 0, behavior: opts.fromCabin ? "auto" : "smooth" });

    if (name === "game") {
      if (!forestGame) {
        forestGame = new ForestGame("game-canvas", {
          onClueFound: handleClueFound,
          onProgress: updateLanternHud,
          onWarmthChange: handleWarmthChange,
          onAllCluesFound: handleAllCluesFound,
          onCabinZoomEnd: handleCabinZoomEnd,
          onReachCabin: () => handleReachCabin(true)
        });
      }
      forestGame.resize();
      forestGame.start();
    } else if (forestGame) {
      forestGame.stop();
    }

    if (name === "reveal") {
      startCountdown();
      if (opts.fromCabin) {
        const flash = document.getElementById("cabin-flash");
        if (flash) {
          requestAnimationFrame(() => {
            setTimeout(() => {
              flash.classList.remove("cabin-flash--active");
            }, 60);
          });
        }
      }
    }
  };

  if (opts.zoomFromIntro && prevEl && prevName !== name && !prefersReducedMotion()) {
    prevEl.classList.add("screen--zoom-out");
    transitionTimer = setTimeout(() => {
      transitionTimer = null;
      commitSwitch();
    }, 360);
    return;
  }

  commitSwitch();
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

    // Masque de brume dynamique hors-écran
    this.fogCanvas = document.createElement("canvas");
    this.fogCtx = this.fogCanvas.getContext("2d");
    this.fogOpacity = 1;

    this.owl = {
      x: 0.50,
      y: 0.87,
      vx: 0,
      vy: 0,
      facing: 1,
      wingPhase: 0,
      bank: 0,
      moving: false,
      invulnTimer: 0
    };

    this.maxWarmth = 3;
    this.warmth = 3;
    this.shakeTimer = 0;
    this.timeSinceClue = 0;

    this.target = { x: 0.50, y: 0.87 };
    this.pointerActive = false;
    this.hasInteracted = false;
    this.ripples = [];
    this.featherTrails = [];
    this.trailTimer = 0;
    this.particles = [];
    this.smoke = [];
    this.smokeTimer = 0;

    this.lanterns = [
      { x: 0.20, y: 0.71, found: false, pop: 0 },
      { x: 0.80, y: 0.67, found: false, pop: 0 },
      { x: 0.22, y: 0.35, found: false, pop: 0 },
      { x: 0.78, y: 0.33, found: false, pop: 0 }
    ];

    // 3 tourbillons de givre patrouillant sur des trajectoires lisibles et équitables
    this.gusts = [
      { cx: 0.50, cy: 0.67, rx: 0.13, ry: 0.025, speed: 1.25, phase: 0, r: 0.042, x: 0.50, y: 0.67, active: true, angle: 0 },
      { cx: 0.25, cy: 0.53, rx: 0.075, ry: 0.06, speed: 1.45, phase: 2.1, r: 0.040, x: 0.25, y: 0.53, active: true, angle: 1.2 },
      { cx: 0.74, cy: 0.49, rx: 0.075, ry: 0.07, speed: 1.35, phase: 4.2, r: 0.040, x: 0.74, y: 0.49, active: true, angle: 2.4 }
    ];

    this.cabin = { x: 0.50, y: 0.21, revealed: false, alpha: 0, reached: false };
    this.finishTimer = 0;
    this._zoomFlashFired = false;
    this._finishFired = false;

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

    // Arbres en bordure (décor) + 7 sapins intérieurs contournables (obstacles doux)
    this.trees = [
      { x: 0.06, y: 0.22, s: 0.92, collidable: false },
      { x: 0.14, y: 0.17, s: 0.78, collidable: false },
      { x: 0.31, y: 0.16, s: 0.72, collidable: false },
      { x: 0.69, y: 0.16, s: 0.74, collidable: false },
      { x: 0.86, y: 0.18, s: 0.80, collidable: false },
      { x: 0.95, y: 0.24, s: 0.94, collidable: false },

      { x: 0.05, y: 0.43, s: 0.96, collidable: false },
      { x: 0.95, y: 0.42, s: 0.98, collidable: false },
      { x: 0.07, y: 0.58, s: 0.88, collidable: false },
      { x: 0.93, y: 0.57, s: 0.88, collidable: false },

      { x: 0.06, y: 0.86, s: 1.04, collidable: false },
      { x: 0.14, y: 0.92, s: 0.92, collidable: false },
      { x: 0.86, y: 0.92, s: 0.94, collidable: false },
      { x: 0.95, y: 0.85, s: 1.06, collidable: false },

      // Sapins intérieurs navigables
      { x: 0.36, y: 0.76, s: 0.82, collidable: true, radius: 0.040 },
      { x: 0.64, y: 0.74, s: 0.84, collidable: true, radius: 0.040 },
      { x: 0.50, y: 0.56, s: 0.94, collidable: true, radius: 0.040 },
      { x: 0.32, y: 0.51, s: 0.82, collidable: true, radius: 0.040 },
      { x: 0.68, y: 0.49, s: 0.84, collidable: true, radius: 0.040 },
      { x: 0.36, y: 0.30, s: 0.80, collidable: true, radius: 0.040 },
      { x: 0.64, y: 0.30, s: 0.80, collidable: true, radius: 0.040 }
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

    this.fogCanvas.width = cssWidth;
    this.fogCanvas.height = cssHeight;
  }

  reset() {
    this.owl = {
      x: 0.50,
      y: 0.87,
      vx: 0,
      vy: 0,
      facing: 1,
      wingPhase: 0,
      bank: 0,
      moving: false,
      invulnTimer: 0
    };
    this.warmth = this.maxWarmth;
    this.shakeTimer = 0;
    this.fogOpacity = 1;
    this.timeSinceClue = 0;
    this.target = { x: 0.50, y: 0.87 };
    this.ripples = [];
    this.featherTrails = [];
    this.particles = [];
    this.smoke = [];
    this.paused = false;
    this.cabin.revealed = false;
    this.cabin.alpha = 0;
    this.cabin.reached = false;
    this.finishTimer = 0;
    this._zoomFlashFired = false;
    this._finishFired = false;
    this.lanterns.forEach((l) => {
      l.found = false;
      l.pop = 0;
    });
    this.gusts.forEach((g) => {
      g.active = true;
      g.x = g.cx + Math.cos(g.phase) * g.rx;
      g.y = g.cy + Math.sin(g.phase) * g.ry;
    });
    this.hasInteracted = false;
    const hint = document.getElementById("game-hint-pill");
    if (hint) hint.classList.remove("hint-pill--hidden");
    this.cb.onProgress(0, this.lanterns.length);
    if (this.cb.onWarmthChange) this.cb.onWarmthChange(this.warmth, this.maxWarmth, "reset");
  }

  revealCabin() {
    if (!this.cabin.revealed) {
      this.cabin.revealed = true;
      this.spawnBurst(this.cabin.x, this.cabin.y, 28, "#fde68a");
      this.gusts.forEach((g) => {
        if (g.active) {
          g.active = false;
          this.spawnBurst(g.x, g.y, 16, "#fde68a");
        }
      });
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

    // Traces de poussière dorée et plumes légères en vol
    for (let i = this.featherTrails.length - 1; i >= 0; i -= 1) {
      const tr = this.featherTrails[i];
      tr.age += dt;
      tr.y += dt * 0.012;
      tr.x += Math.sin(this.elapsed * 3.2 + tr.drift) * dt * 0.008;
      if (tr.age > 1.8) this.featherTrails.splice(i, 1);
    }

    // Secousse courte lors d'une rafale
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Clignotement doux d'invulnérabilité
    if (this.owl.invulnTimer > 0) {
      this.owl.invulnTimer = Math.max(0, this.owl.invulnTimer - dt);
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

    // Dissipation douce de la brume une fois le refuge révélé
    if (this.cabin.revealed) {
      this.fogOpacity = Math.max(0, this.fogOpacity - dt * 0.65);
    }

    // Tourbillons de givre patrouilleurs
    for (let i = 0; i < this.gusts.length; i += 1) {
      const g = this.gusts[i];
      if (!g.active) continue;
      if (!this.paused) {
        g.phase += dt * g.speed;
      }
      g.angle += dt * 4.8;
      g.x = g.cx + Math.cos(g.phase) * g.rx;
      g.y = g.cy + Math.sin(g.phase * 1.15) * g.ry;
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

    // Transition zoom cinématique vers la fenêtre du refuge
    if (this.cabin.reached) {
      this.finishTimer += dt;
      this.owl.wingPhase += dt * 11;
      // Aluco glisse doucement vers la fenêtre illuminée
      this.owl.x += (this.cabin.x - this.owl.x) * Math.min(1, dt * 4.5);
      this.owl.y += (this.cabin.y - 0.02 - this.owl.y) * Math.min(1, dt * 4.5);
      this.owl.bank *= Math.max(0, 1 - dt * 8);

      if (this.finishTimer >= 1.1 && !this._zoomFlashFired) {
        this._zoomFlashFired = true;
        if (this.cb.onCabinZoomEnd) this.cb.onCabinZoomEnd();
      }
      if (this.finishTimer >= 1.45 && !this._finishFired) {
        this._finishFired = true;
        this.cb.onReachCabin();
      }
      return;
    }

    if (this.paused) return;

    if (!this.cabin.revealed) {
      this.timeSinceClue += dt;
    }

    // Clavier (flèches / WASD / ZQSD)
    let kx = 0;
    let ky = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a") || this.keys.has("q")) kx -= 1;
    if (this.keys.has("arrowright") || this.keys.has("d")) kx += 1;
    if (this.keys.has("arrowup") || this.keys.has("w") || this.keys.has("z")) ky -= 1;
    if (this.keys.has("arrowdown") || this.keys.has("s")) ky += 1;

    if (kx !== 0 || ky !== 0) {
      const mag = Math.hypot(kx, ky);
      this.target.x = Math.max(0.08, Math.min(0.92, this.owl.x + (kx / mag) * 0.14));
      this.target.y = Math.max(0.20, Math.min(0.91, this.owl.y + (ky / mag) * 0.14));
    }

    // Vol fluide vers la cible
    const dx = this.target.x - this.owl.x;
    const dy = this.target.y - this.owl.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.006) {
      const maxSpeed = 0.27;
      const desiredSpeed = Math.min(maxSpeed, dist * 3.8);
      const tx = (dx / dist) * desiredSpeed;
      const ty = (dy / dist) * desiredSpeed;
      this.owl.vx += (tx - this.owl.vx) * Math.min(1, dt * 9.5);
      this.owl.vy += (ty - this.owl.vy) * Math.min(1, dt * 9.5);
      this.owl.moving = true;
      if (Math.abs(this.owl.vx) > 0.015) {
        this.owl.facing = this.owl.vx > 0 ? 1 : -1;
      }
      this.owl.wingPhase += dt * 13.5;
      const targetBank = Math.max(-0.24, Math.min(0.24, this.owl.vx * 0.95));
      this.owl.bank += (targetBank - this.owl.bank) * Math.min(1, dt * 8);

      this.trailTimer += dt;
      if (this.trailTimer > 0.085) {
        this.trailTimer = 0;
        this.featherTrails.push({
          x: this.owl.x + (Math.random() - 0.5) * 0.032,
          y: this.owl.y + 0.008 + (Math.random() - 0.5) * 0.012,
          r: 1.8 + Math.random() * 2.2,
          age: 0,
          drift: Math.random() * Math.PI * 2,
          gold: Math.random() > 0.42
        });
      }
    } else {
      this.owl.vx *= Math.max(0, 1 - dt * 10);
      this.owl.vy *= Math.max(0, 1 - dt * 10);
      this.owl.moving = false;
      this.owl.wingPhase += dt * 5.8;
      this.owl.bank *= Math.max(0, 1 - dt * 7);
    }

    this.owl.x = Math.max(0.08, Math.min(0.92, this.owl.x + this.owl.vx * dt));
    this.owl.y = Math.max(0.20, Math.min(0.91, this.owl.y + this.owl.vy * dt));

    // Collision douce (glissade radiale) autour des sapins intérieurs
    const minDim = Math.min(this.w, this.h);
    for (let i = 0; i < this.trees.length; i += 1) {
      const t = this.trees[i];
      if (!t.collidable) continue;
      const rx = (this.owl.x - t.x) * this.w;
      const ry = (this.owl.y - (t.y + 0.005)) * this.h;
      const d = Math.hypot(rx, ry);
      const minR = (t.radius || 0.040) * minDim + minDim * 0.018;
      if (d < minR) {
        const nx = d > 0.001 ? rx / d : 0;
        const ny = d > 0.001 ? ry / d : 1;
        this.owl.x = Math.max(0.08, Math.min(0.92, t.x + (nx * minR) / this.w));
        this.owl.y = Math.max(0.20, Math.min(0.91, t.y + 0.005 + (ny * minR) / this.h));
      }
    }

    // Collision avec les tourbillons de givre
    if (!this.cabin.revealed && this.owl.invulnTimer <= 0) {
      for (let i = 0; i < this.gusts.length; i += 1) {
        const g = this.gusts[i];
        if (!g.active) continue;
        const gx = (this.owl.x - g.x) * this.w;
        const gy = (this.owl.y - g.y) * this.h;
        const gd = Math.hypot(gx, gy);
        const hitDist = (g.r + 0.022) * minDim;
        if (gd < hitDist) {
          this.warmth = Math.max(0, this.warmth - 1);
          this.owl.invulnTimer = 1.45;
          this.shakeTimer = 0.28;
          this.spawnBurst(this.owl.x, this.owl.y, 18, "#7dd3fc");

          // Légère poussée de recul hors de la rafale
          const px = gd > 0.001 ? gx / gd : 0;
          const py = gd > 0.001 ? gy / gd : 1;
          this.owl.vx = px * 0.28;
          this.owl.vy = py * 0.28;
          this.target.x = Math.max(0.08, Math.min(0.92, this.owl.x + px * 0.09));
          this.target.y = Math.max(0.20, Math.min(0.91, this.owl.y + py * 0.09));

          if (this.warmth <= 0) {
            this.owl.x = 0.50;
            this.owl.y = 0.87;
            this.owl.vx = 0;
            this.owl.vy = 0;
            this.target.x = 0.50;
            this.target.y = 0.87;
            this.pointerActive = false;
            this.keys.clear();
            this.warmth = this.maxWarmth;
            this.spawnBurst(this.owl.x, this.owl.y, 20, "#bae6fd");
            if (this.cb.onWarmthChange) this.cb.onWarmthChange(this.warmth, this.maxWarmth, "reset");
          } else if (this.cb.onWarmthChange) {
            this.cb.onWarmthChange(this.warmth, this.maxWarmth, "hit");
          }
          break;
        }
      }
    }

    // Collision avec les 4 lanternes
    for (let i = 0; i < this.lanterns.length; i += 1) {
      const l = this.lanterns[i];
      if (l.found) continue;
      const dPx = Math.hypot((this.owl.x - l.x) * this.w, (this.owl.y - l.y) * this.h);
      if (dPx < minDim * 0.095) {
        l.found = true;
        this.timeSinceClue = 0;
        this.pointerActive = false;
        this.keys.clear();
        this.spawnBurst(l.x, l.y, 22, "#fde68a");
        if (this.warmth < this.maxWarmth) {
          this.warmth = Math.min(this.maxWarmth, this.warmth + 1);
          if (this.cb.onWarmthChange) this.cb.onWarmthChange(this.warmth, this.maxWarmth, "heal");
        }
        const count = this.lanterns.filter((item) => item.found).length;
        this.cb.onProgress(count, this.lanterns.length);
        this.paused = true;
        this.cb.onClueFound(i, count === this.lanterns.length);
        break;
      }
    }

    // Collision avec le refuge illuminé
    if (this.cabin.revealed && !this.cabin.reached && this.cabin.alpha > 0.6) {
      const dCab = Math.hypot((this.owl.x - this.cabin.x) * this.w, (this.owl.y - (this.cabin.y + 0.05)) * this.h);
      if (dCab < minDim * 0.12) {
        this.cabin.reached = true;
        this._finishFired = false;
        this._zoomFlashFired = false;
        this.finishTimer = 0;
        this.pointerActive = false;
        this.keys.clear();
        this.spawnBurst(this.cabin.x, this.cabin.y, 40, "#fde68a");
      }
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.clearRect(0, 0, w, h);

    // Transformation caméra : micro-secousse + zoom cinématique final vers le refuge
    ctx.save();
    if (this.shakeTimer > 0) {
      const intensity = (this.shakeTimer / 0.28) * 6;
      ctx.translate((Math.random() - 0.5) * intensity * 2, (Math.random() - 0.5) * intensity * 2);
    }

    let zoomT = 0;
    if (this.cabin.reached) {
      zoomT = Math.min(1, this.finishTimer / 1.35);
      const e = zoomT < 0.5
        ? 4 * zoomT * zoomT * zoomT
        : 1 - Math.pow(-2 * zoomT + 2, 3) / 2;
      const scale = 1 + e * 2.6;
      const focusX = w * 0.5 + (this.cabin.x * w - w * 0.5) * e;
      const focusY = h * 0.5 + ((this.cabin.y - 0.01) * h - h * 0.5) * e;
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(scale, scale);
      ctx.translate(-focusX, -focusY);
    }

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
      ctx.moveTo(this.owl.x * w, this.owl.y * h);
      ctx.quadraticCurveTo(w * 0.50, (this.owl.y + this.cabin.y) * 0.52 * h, this.cabin.x * w, (this.cabin.y + 0.06) * h);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4. Traînée de poussière dorée et plumes légères d'Aluco
    for (let i = 0; i < this.featherTrails.length; i += 1) {
      const tr = this.featherTrails[i];
      const alpha = Math.max(0, 1 - tr.age / 1.8) * 0.62;
      ctx.fillStyle = tr.gold
        ? "rgba(253, 230, 138, " + alpha.toFixed(2) + ")"
        : "rgba(186, 230, 253, " + alpha.toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(tr.x * w, tr.y * h, tr.r * (1 - tr.age / 2.2), 0, Math.PI * 2);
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

    // 6. Éléments triés par profondeur (Y) : arbres, cabane, lanternes, tourbillons, Aluco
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

    for (let i = 0; i < this.gusts.length; i += 1) {
      const g = this.gusts[i];
      if (g.active) {
        drawList.push({ y: g.y, draw: () => this.drawGust(g, i) });
      }
    }

    drawList.push({ y: this.owl.y, draw: () => this.drawOwl(this.owl.x * w, this.owl.y * h, zoomT) });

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

    // 8b. Brume nocturne dynamique avec halos percés
    if (this.fogOpacity > 0.01) {
      this.renderFog(w, h);
    }

    // 8c. Subtile étincelle guide vers la lanterne la plus proche si besoin
    if (!this.cabin.revealed && this.timeSinceClue > 4.5 && !this.paused) {
      let nearest = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.lanterns.length; i += 1) {
        const l = this.lanterns[i];
        if (l.found) continue;
        const d = Math.hypot(l.x - this.owl.x, l.y - this.owl.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = l;
        }
      }
      if (nearest && bestDist > 0.09) {
        const angle = Math.atan2((nearest.y - this.owl.y) * h, (nearest.x - this.owl.x) * w);
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 4.5);
        const gx = this.owl.x * w + Math.cos(angle) * 44;
        const gy = this.owl.y * h + Math.sin(angle) * 44;
        ctx.save();
        ctx.globalAlpha = 0.65 * pulse;
        ctx.fillStyle = "#fde68a";
        ctx.translate(gx, gy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, -4.5);
        ctx.lineTo(-1.5, 0);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore(); // Fin de la transformation caméra (secousse + zoom)

    // 9. Lueur dorée grandissante pendant le zoom dans le refuge
    if (this.cabin.reached && zoomT > 0.45) {
      const glowAlpha = Math.min(1, (zoomT - 0.45) / 0.55);
      const portalGlow = ctx.createRadialGradient(w * 0.5, h * 0.48, 12, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
      portalGlow.addColorStop(0, "rgba(254, 243, 199, " + (glowAlpha * 0.92).toFixed(2) + ")");
      portalGlow.addColorStop(0.55, "rgba(251, 191, 36, " + (glowAlpha * 0.56).toFixed(2) + ")");
      portalGlow.addColorStop(1, "rgba(245, 158, 11, " + (glowAlpha * 0.25).toFixed(2) + ")");
      ctx.fillStyle = portalGlow;
      ctx.fillRect(0, 0, w, h);
    }

    // 10. Léger vignettage nocturne pour l'ambiance cosy
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, "rgba(7, 20, 38, 0)");
    vig.addColorStop(1, "rgba(5, 14, 28, 0.36)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  renderFog(w, h) {
    const fctx = this.fogCtx;
    if (!fctx) return;
    const minDim = Math.min(w, h);

    fctx.globalCompositeOperation = "source-over";
    fctx.clearRect(0, 0, w, h);
    fctx.fillStyle = "rgba(4, 13, 28, " + (0.66 * this.fogOpacity).toFixed(3) + ")";
    fctx.fillRect(0, 0, w, h);

    fctx.globalCompositeOperation = "destination-out";

    const cutHole = (cx, cy, r, strength) => {
      const grad = fctx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
      grad.addColorStop(0, "rgba(0, 0, 0, " + strength + ")");
      grad.addColorStop(0.6, "rgba(0, 0, 0, " + (strength * 0.55) + ")");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      fctx.fillStyle = grad;
      fctx.beginPath();
      fctx.arc(cx, cy, r, 0, Math.PI * 2);
      fctx.fill();
    };

    // Grand halo chaleureux autour d'Aluco
    cutHole(this.owl.x * w, this.owl.y * h, minDim * 0.25, 1);

    // Lanternes : grand halo permanent si trouvée, lueur pulsante discrète sinon
    for (let i = 0; i < this.lanterns.length; i += 1) {
      const l = this.lanterns[i];
      if (l.found) {
        cutHole(l.x * w, l.y * h, minDim * 0.17, 0.94);
      } else {
        const pulse = 0.85 + 0.18 * Math.sin(this.elapsed * 3.1 + i * 1.5);
        cutHole(l.x * w, l.y * h, minDim * 0.092 * pulse, 0.78);
      }
    }

    // Tourbillons légèrement visibles pour qu'ils restent lisibles et équitables
    for (let i = 0; i < this.gusts.length; i += 1) {
      const g = this.gusts[i];
      if (g.active) {
        cutHole(g.x * w, g.y * h, minDim * 0.075, 0.55);
      }
    }

    // Cabane révélée
    if (this.cabin.revealed) {
      cutHole(this.cabin.x * w, this.cabin.y * h, minDim * 0.24, 1);
    }

    fctx.globalCompositeOperation = "source-over";
    this.ctx.drawImage(this.fogCanvas, 0, 0, w, h);
  }

  drawGust(g, index) {
    const ctx = this.ctx;
    const x = g.x * this.w;
    const y = g.y * this.h;
    const minDim = Math.min(this.w, this.h);
    const rad = g.r * minDim;

    ctx.save();
    ctx.translate(x, y);

    // Halo glacé translucide
    const frostHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, rad * 1.45);
    frostHalo.addColorStop(0, "rgba(186, 230, 253, 0.42)");
    frostHalo.addColorStop(0.5, "rgba(125, 211, 252, 0.20)");
    frostHalo.addColorStop(1, "rgba(125, 211, 252, 0)");
    ctx.fillStyle = frostHalo;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Spirales de vent en rotation
    ctx.rotate(g.angle);
    for (let arm = 0; arm < 3; arm += 1) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * arm) / 3);
      ctx.strokeStyle = arm % 2 === 0 ? "rgba(224, 242, 254, 0.78)" : "rgba(125, 211, 252, 0.68)";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.72, 0.1, Math.PI * 0.78);
      ctx.stroke();

      ctx.strokeStyle = "rgba(186, 230, 253, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.42, 0.45, Math.PI * 1.15);
      ctx.stroke();
      ctx.restore();
    }

    // Flocons orbitant autour du tourbillon
    for (let f = 0; f < 4; f += 1) {
      const fa = g.angle * 0.5 + (Math.PI * 2 * f) / 4 + index;
      const fx = Math.cos(fa) * rad * 0.92;
      const fy = Math.sin(fa) * rad * 0.92;
      ctx.fillStyle = "rgba(240, 249, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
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

  drawOwl(x, y, zoomT) {
    const ctx = this.ctx;
    const flap = Math.sin(this.owl.wingPhase);
    const hoverY = -6 + Math.sin(this.owl.wingPhase * 0.5) * 3.5;
    const wingLift = flap * (this.owl.moving ? 14 : 9);
    const shadowScale = 1 - Math.abs(flap) * 0.12;
    const fadeOut = this.cabin.reached ? Math.max(0, 1 - zoomT * 1.15) : 1;

    ctx.save();
    ctx.translate(x, y);

    if (this.owl.invulnTimer > 0 && Math.floor(this.owl.invulnTimer * 12) % 2 === 0) {
      ctx.globalAlpha = 0.45 * fadeOut;
    } else {
      ctx.globalAlpha = fadeOut;
    }

    // Halo doré chaleureux projeté sur la neige
    const owlGlow = ctx.createRadialGradient(0, hoverY + 8, 4, 0, hoverY + 8, 66);
    owlGlow.addColorStop(0, "rgba(254, 240, 138, 0.36)");
    owlGlow.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = owlGlow;
    ctx.beginPath();
    ctx.arc(0, hoverY + 8, 66, 0, Math.PI * 2);
    ctx.fill();

    // Ombre ovale douce sur la neige en dessous
    ctx.fillStyle = "rgba(18, 44, 78, 0.24)";
    ctx.beginPath();
    ctx.ellipse(0, 22, 16 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Position en vol + léger roulis (bank)
    ctx.translate(0, hoverY);
    ctx.rotate(this.owl.bank);

    // Petite lanterne/étoile dorée portée doucement sous les serres
    const charmY = 14 + Math.sin(this.elapsed * 4.5) * 1.4;
    ctx.strokeStyle = "rgba(253, 230, 138, 0.65)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, charmY - 4);
    ctx.stroke();

    const charmHalo = ctx.createRadialGradient(0, charmY, 1, 0, charmY, 14);
    charmHalo.addColorStop(0, "rgba(254, 243, 199, 0.95)");
    charmHalo.addColorStop(0.5, "rgba(251, 191, 36, 0.45)");
    charmHalo.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = charmHalo;
    ctx.beginPath();
    ctx.arc(0, charmY, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.arc(0, charmY, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(0, charmY, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Queue en éventail
    ctx.fillStyle = "#6e442c";
    ctx.beginPath();
    ctx.moveTo(-7, 7);
    ctx.quadraticCurveTo(0, 16, 7, 7);
    ctx.closePath();
    ctx.fill();

    // Ailes battantes (Chouette hulotte : brun fauve, pointes sombres, lisérés crème)
    const drawWing = (side) => {
      ctx.save();
      ctx.scale(side, 1);

      ctx.fillStyle = "#8c5a3c";
      ctx.beginPath();
      ctx.moveTo(8, -2);
      ctx.quadraticCurveTo(22, -16 - wingLift * 0.5, 34, -4 - wingLift);
      ctx.quadraticCurveTo(32, 6 - wingLift * 0.65, 22, 8 - wingLift * 0.3);
      ctx.quadraticCurveTo(14, 8, 8, 4);
      ctx.closePath();
      ctx.fill();

      // Pointes primaires sombres
      ctx.fillStyle = "#5a3622";
      ctx.beginPath();
      ctx.moveTo(22, -8 - wingLift * 0.65);
      ctx.quadraticCurveTo(30, -10 - wingLift * 0.9, 34, -4 - wingLift);
      ctx.quadraticCurveTo(32, 5 - wingLift * 0.65, 23, 6 - wingLift * 0.3);
      ctx.closePath();
      ctx.fill();

      // Reflet plume fauve clair
      ctx.strokeStyle = "rgba(220, 184, 150, 0.72)";
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(11, -1);
      ctx.quadraticCurveTo(19, -8 - wingLift * 0.35, 27, -3 - wingLift * 0.72);
      ctx.stroke();

      ctx.restore();
    };

    drawWing(-1);
    drawWing(1);

    // Corps arrondi plumeté
    ctx.fillStyle = "#9e6b47";
    ctx.beginPath();
    ctx.ellipse(0, 1, 11.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Poitrail crème tacheté
    ctx.fillStyle = "#f6ece1";
    ctx.beginPath();
    ctx.ellipse(0, 2.5, 8.2, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Petits chevrons de plumes brunes sur le poitrail
    ctx.strokeStyle = "rgba(110, 68, 44, 0.55)";
    ctx.lineWidth = 1.25;
    ctx.lineCap = "round";
    [[-3, 1], [3, 1], [0, 4.5], [-2.5, 7.5], [2.5, 7.5]].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.moveTo(cx - 1.5, cy - 0.8);
      ctx.lineTo(cx, cy + 0.8);
      ctx.lineTo(cx + 1.5, cy - 0.8);
      ctx.stroke();
    });

    // Petite écharpe bleu glacier en hommage au style d'hiver
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(-8.5, -7.5, 17, 4.2, 2.2);
    ctx.fill();

    // Tête ronde de chouette hulotte (Strix aluco)
    ctx.save();
    ctx.translate(this.owl.facing * 1.2, -11.5);

    ctx.fillStyle = "#8c5a3c";
    ctx.beginPath();
    ctx.ellipse(0, 0, 11.2, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Disque facial en cœur clair bordé de brun
    ctx.fillStyle = "#f2e6d8";
    ctx.strokeStyle = "#6e442c";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 6.2);
    ctx.bezierCurveTo(-10.5, 5.2, -10.5, -6.5, -4, -6.2);
    ctx.quadraticCurveTo(0, -5.8, 0, -3.4);
    ctx.quadraticCurveTo(0, -5.8, 4, -6.2);
    ctx.bezierCurveTo(10.5, -6.5, 10.5, 5.2, 0, 6.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Grands yeux sombres cerclés d'ambre chaud + reflets
    [-4.1, 4.1].forEach((ex) => {
      ctx.fillStyle = "#d97706";
      ctx.beginPath();
      ctx.arc(ex, -0.5, 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#17171f";
      ctx.beginPath();
      ctx.arc(ex, -0.5, 2.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex + 0.7, -1.2, 0.75, 0, Math.PI * 2);
      ctx.fill();
    });

    // Petit bec doré courbé
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(-2, 1.3);
    ctx.lineTo(2, 1.3);
    ctx.lineTo(0, 4.6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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

function handleWarmthChange(warmth, maxWarmth, reason) {
  const feathers = document.querySelectorAll(".feather-pip");
  feathers.forEach((el, idx) => {
    el.classList.toggle("feather-pip--lost", idx >= warmth);
  });

  const meter = document.querySelector(".warmth-meter");
  const prompt = document.getElementById("game-prompt");
  if (reason === "hit") {
    if (meter) {
      meter.classList.remove("warmth-meter--hit");
      void meter.offsetWidth;
      meter.classList.add("warmth-meter--hit");
    }
    if (prompt && !prompt.classList.contains("game-prompt--finale")) {
      prompt.textContent = "Brrr, une rafale de givre ! Aluco a perdu une plume de chaleur…";
    }
  } else if (reason === "reset") {
    if (prompt && !prompt.classList.contains("game-prompt--finale")) {
      prompt.textContent = "Aluco retourne se réchauffer à l'entrée — tes lanternes restent allumées ✨";
    }
  } else if (reason === "heal") {
    if (prompt && !prompt.classList.contains("game-prompt--finale")) {
      prompt.textContent = "La lanterne réchauffe Aluco (+1 plume) ! Continue la balade…";
    }
  }
}

function handleCabinZoomEnd() {
  const flash = document.getElementById("cabin-flash");
  if (flash) flash.classList.add("cabin-flash--active");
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
  btn.textContent = isLast ? "Découvrir le refuge ✨" : "Continuer le vol";

  document.getElementById("clue-modal").hidden = false;
}

function handleAllCluesFound() {
  const prompt = document.getElementById("game-prompt");
  if (prompt) {
    prompt.textContent = "La brume se lève… un refuge vient de s'illuminer au fond des bois ! Guide Aluco vers sa fenêtre ✨";
    prompt.classList.add("game-prompt--finale");
  }
}

function handleReachCabin(fromCabin) {
  try {
    localStorage.setItem(STORAGE_KEYS.completed, "1");
  } catch (_) { /* ignore */ }
  showScreen("reveal", { fromCabin: Boolean(fromCabin), zoomIn: true });
}

function initGameControls() {
  document.getElementById("btn-start-game").addEventListener("click", () => {
    showScreen("game", { zoomFromIntro: true, zoomIn: true });
  });

  document.getElementById("btn-skip-returned").addEventListener("click", () => {
    showScreen("reveal", { zoomIn: true });
  });

  document.getElementById("btn-skip-game").addEventListener("click", () => {
    handleReachCabin(false);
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
      prompt.textContent = "Guide Aluco à travers la brume vers une lanterne dorée pour révéler son indice…";
      prompt.classList.remove("game-prompt--finale");
    }
    const flash = document.getElementById("cabin-flash");
    if (flash) flash.classList.remove("cabin-flash--active");
    handleWarmthChange(3, 3, "silent");
    if (forestGame) forestGame.reset();
    showScreen("game", { zoomIn: true });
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
   Menu interactif (localStorage + Web3Forms)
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
          data.sent = true;
          try {
            localStorage.setItem(STORAGE_KEYS.menu, JSON.stringify(data));
          } catch (_) { /* ignore */ }
          renderReceipt(
            data,
            "Envoyé à Ivan ✓",
            "Ta commande a bien été transmise à Ivan ! Tu peux modifier tes choix quand tu veux si tu changes d'avis.",
            false
          );
        } else {
          throw new Error("submit failed");
        }
      } catch (_) {
        renderReceipt(
          data,
          "Enregistré ici ✓",
          "L'envoi automatique n'a pas pu aboutir (vérifie ta connexion) : clique sur « Modifier mes choix » pour réessayer, ou copie ta commande ci-dessous.",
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
        "Ton menu est bien sauvegardé sur cet appareil ! Tu peux copier ta commande ci-dessous.",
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
          saved.sent ? "Envoyé à Ivan ✓" : "Enregistré ici ✓",
          "Voici ta dernière commande sauvegardée. Tu peux la modifier et la renvoyer à Ivan quand tu veux !",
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
