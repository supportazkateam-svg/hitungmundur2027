/* ==========================================================================
   COUNTDOWN // 2027 — Swiss Editorial Engine
   - Apple-style rolling digit wheels
   - Light Theme (Gallery Paper + Swiss Confetti on Midnight)
   - Dark Theme (Midnight NYE 2027 + Fireworks Canvas + Real MP3 Audio SFX)
   ========================================================================== */

(function () {
  "use strict";

  const TARGET_DATE = new Date(2027, 0, 1, 0, 0, 0, 0);
  const YEAR_START = new Date(2026, 0, 1, 0, 0, 0, 0);
  const YEAR_SPAN_MS = TARGET_DATE.getTime() - YEAR_START.getTime();
  const AUDIO_SRC = "./assets/fireworks.mp3";

  const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const ID_MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  // DOM References
  const dom = {
    tzReadout: document.getElementById("tz-readout"),
    currentDate: document.getElementById("current-date"),
    liveClock: document.getElementById("live-clock"),
    issueTag: document.getElementById("issue-tag"),
    introCopy: document.getElementById("intro-copy"),
    footerHint: document.getElementById("footer-hint"),

    valDays: document.getElementById("val-days"),
    valHours: document.getElementById("val-hours"),
    valMinutes: document.getElementById("val-minutes"),
    valSeconds: document.getElementById("val-seconds"),

    progressPct: document.getElementById("progress-pct"),
    progressFill: document.getElementById("progress-fill"),

    themeLightBtn: document.getElementById("theme-light-btn"),
    themeDarkBtn: document.getElementById("theme-dark-btn"),
    audioBtn: document.getElementById("audio-btn"),
    audioLabel: document.getElementById("audio-label"),
    audioIconOff: document.getElementById("audio-icon-off"),
    audioIconOn: document.getElementById("audio-icon-on"),

    launchBtn: document.getElementById("launch-btn"),
    simBtn: document.getElementById("sim-btn"),
    simBtnLabel: document.getElementById("sim-btn-label"),
    liveLabel: document.getElementById("live-label"),

    fireworksCanvas: document.getElementById("fireworks-canvas"),
    confettiCanvas: document.getElementById("confetti-canvas"),
  };

  const state = {
    theme: "light",
    audioEnabled: false,
    isSimulating: false,
    celebrating: false,
    prevValues: { d: null, h: null, m: null, s: null },
  };

  function pad2(value) {
    return String(Math.max(0, Math.floor(value))).padStart(2, "0");
  }

  function detectTimezoneLabel() {
    const offsetMin = -new Date().getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const absMin = Math.abs(offsetMin);
    const hours = Math.floor(absMin / 60);
    const mins = absMin % 60;
    const utcStr = mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${pad2(mins)}`;

    let zoneName = "";
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (offsetMin === 420 && tz.includes("Asia/")) zoneName = "WIB";
      else if (offsetMin === 480 && tz.includes("Asia/")) zoneName = "WITA";
      else if (offsetMin === 540 && tz.includes("Asia/")) zoneName = "WIT";
      else {
        const parts = new Intl.DateTimeFormat("id-ID", { timeZoneName: "short" }).formatToParts(new Date());
        const tzPart = parts.find((p) => p.type === "timeZoneName");
        if (tzPart && !tzPart.value.startsWith("GMT") && !tzPart.value.startsWith("UTC")) {
          zoneName = tzPart.value;
        }
      }
    } catch {
      // Fallback to UTC offset only
    }

    return zoneName ? `${zoneName} / ${utcStr}` : utcStr;
  }

  // =========================================================================
  // 1. Real MP3 Fireworks Audio Controller (./assets/fireworks.mp3)
  // =========================================================================
  const sfx = (function createFireworkAudio() {
    const POOL_SIZE = 4;
    const pool = [];
    let poolIndex = 0;
    let lastPlayAt = 0;
    let celebrationLoop = null;

    for (let i = 0; i < POOL_SIZE; i++) {
      const el = new Audio(AUDIO_SRC);
      el.preload = "auto";
      pool.push(el);
    }

    function playBurst(force = false) {
      if (!state.audioEnabled || state.theme !== "dark") return;
      const now = performance.now();
      if (!force && now - lastPlayAt < 1100) return;
      lastPlayAt = now;

      const audio = pool[poolIndex];
      poolIndex = (poolIndex + 1) % POOL_SIZE;

      try {
        audio.pause();
        // Start at varied natural burst offsets inside the 6s sample
        const offsets = [0, 0.9, 1.8, 2.7];
        audio.currentTime = force ? 0 : offsets[Math.floor(Math.random() * offsets.length)];
        audio.volume = force ? 0.8 : 0.52 + Math.random() * 0.22;
        audio.play().catch(() => {});
      } catch {
        // Ignore playback errors before user gesture
      }
    }

    function startCelebrationLoop() {
      if (!state.audioEnabled || state.theme !== "dark") return;
      stopCelebrationLoop();
      if (!celebrationLoop) {
        celebrationLoop = new Audio(AUDIO_SRC);
        celebrationLoop.loop = true;
        celebrationLoop.volume = 0.72;
      }
      celebrationLoop.currentTime = 0;
      celebrationLoop.play().catch(() => {});
    }

    function stopCelebrationLoop() {
      if (celebrationLoop) {
        celebrationLoop.pause();
        celebrationLoop.currentTime = 0;
      }
    }

    function stopAll() {
      stopCelebrationLoop();
      pool.forEach((a) => {
        a.pause();
        a.currentTime = 0;
      });
    }

    return { playBurst, startCelebrationLoop, stopCelebrationLoop, stopAll };
  })();

  // =========================================================================
  // 2. Apple-Style Rolling Digit Wheel
  // =========================================================================
  function createRollingCounter(container) {
    let currentStr = "";
    const cleanupTimers = new WeakMap();

    function buildWheel(char) {
      const wheel = document.createElement("span");
      wheel.className = "digit-wheel";
      const track = document.createElement("span");
      track.className = "digit-track";
      const glyph = document.createElement("span");
      glyph.className = "digit-glyph";
      glyph.textContent = char;
      track.appendChild(glyph);
      wheel.appendChild(track);
      return wheel;
    }

    function rollWheel(wheel, prevChar, nextChar, delayMs) {
      const track = wheel.querySelector(".digit-track");
      if (!track) return;

      const prevTimer = cleanupTimers.get(track);
      if (prevTimer) window.clearTimeout(prevTimer);

      const startRoll = () => {
        track.classList.remove("is-rolling");
        track.innerHTML =
          `<span class="digit-glyph">${nextChar}</span>` +
          `<span class="digit-glyph">${prevChar}</span>`;
        track.style.transform = "translate3d(0, -50%, 0)";

        void track.offsetHeight;

        track.classList.add("is-rolling");
        track.style.transform = "translate3d(0, 0, 0)";

        const timer = window.setTimeout(() => {
          track.classList.remove("is-rolling");
          track.innerHTML = `<span class="digit-glyph">${nextChar}</span>`;
          track.style.transform = "translate3d(0, 0, 0)";
        }, 540);
        cleanupTimers.set(track, timer);
      };

      if (delayMs > 0) {
        const delayTimer = window.setTimeout(startRoll, delayMs);
        cleanupTimers.set(track, delayTimer);
      } else {
        startRoll();
      }
    }

    return function setValue(nextStr) {
      if (nextStr === currentStr) return;

      if (!currentStr || currentStr.length !== nextStr.length) {
        container.innerHTML = "";
        for (let i = 0; i < nextStr.length; i++) {
          container.appendChild(buildWheel(nextStr[i]));
        }
        currentStr = nextStr;
        return;
      }

      const wheels = container.children;
      const len = nextStr.length;
      for (let i = 0; i < len; i++) {
        if (currentStr[i] !== nextStr[i]) {
          const stagger = (len - 1 - i) * 35;
          rollWheel(wheels[i], currentStr[i], nextStr[i], stagger);
        }
      }
      currentStr = nextStr;
    };
  }

  const counters = {
    d: createRollingCounter(dom.valDays),
    h: createRollingCounter(dom.valHours),
    m: createRollingCounter(dom.valMinutes),
    s: createRollingCounter(dom.valSeconds),
  };

  function updateDigitWithTransition(nextValue, key) {
    if (state.prevValues[key] === nextValue) return;
    state.prevValues[key] = nextValue;
    counters[key](nextValue);
  }

  // =========================================================================
  // 3. Dark-Mode Exclusive Fireworks Engine (NYE 2027 Midnight Palette)
  // =========================================================================
  const fireworks = (function createFireworksEngine() {
    const ctx = dom.fireworksCanvas.getContext("2d");
    const PALETTE = ["#FF4500", "#F5F4F0", "#E8C476", "#FF7847", "#FFF8EA"];
    const SHELLS = ["chrysanthemum", "willow", "ring"];

    let width = 0;
    let height = 0;
    let running = false;
    let rafId = null;
    let finaleInterval = null;
    let nextAmbientAt = 0;

    let stars = [];
    let rockets = [];
    let particles = [];
    let flashes = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      dom.fireworksCanvas.width = Math.floor(width * dpr);
      dom.fireworksCanvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const starCount = Math.min(110, Math.max(45, Math.floor((width * height) / 14000)));
      stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        r: Math.random() * 1.15 + 0.25,
        alpha: Math.random() * 0.4 + 0.12,
        speed: Math.random() * 0.0018 + 0.0006,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    function launchTo(targetX, targetY, playForcedSound = false) {
      if (!running) return;
      const startX =
        targetX !== undefined
          ? targetX + (Math.random() - 0.5) * 60
          : width * (0.14 + Math.random() * 0.72);
      const destX = targetX !== undefined ? targetX : startX + (Math.random() - 0.5) * 40;
      const destY =
        targetY !== undefined ? targetY : height * (0.14 + Math.random() * 0.34);

      rockets.push({
        x: startX,
        y: height + 8,
        targetX: destX,
        targetY: destY,
        speed: 10 + Math.random() * 3.5,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        shell: SHELLS[Math.floor(Math.random() * SHELLS.length)],
        trail: [],
        playForcedSound,
      });
    }

    function explode(r) {
      flashes.push({ x: r.x, y: r.y, radius: 110, alpha: 0.16, color: r.color });
      const secondary = PALETTE[Math.floor(Math.random() * PALETTE.length)];

      if (r.shell === "ring") {
        const count = 40;
        const speed = 3.7;
        for (let i = 0; i < count; i++) {
          const a = (Math.PI * 2 * i) / count;
          particles.push({
            x: r.x, y: r.y, px: r.x, py: r.y,
            vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            color: r.color, alpha: 1, gravity: 0.032, drag: 0.978, decay: 0.015, size: 1.9,
          });
        }
      } else if (r.shell === "willow") {
        const count = 56;
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = Math.random() * 3.8 + 0.8;
          particles.push({
            x: r.x, y: r.y, px: r.x, py: r.y,
            vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            color: "#E8C476", alpha: 1, gravity: 0.068, drag: 0.968, decay: 0.009 + Math.random() * 0.004, size: 1.8,
          });
        }
      } else {
        const count = 60;
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = Math.random() * 4.6 + 1.2;
          particles.push({
            x: r.x, y: r.y, px: r.x, py: r.y,
            vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            color: Math.random() > 0.25 ? r.color : secondary,
            alpha: 1, gravity: 0.05, drag: 0.975, decay: 0.012 + Math.random() * 0.006, size: 1.6 + Math.random() * 1.1,
          });
        }
      }

      sfx.playBurst(r.playForcedSound);
    }

    function render(nowMs) {
      if (!running) return;
      ctx.clearRect(0, 0, width, height);

      if (nowMs >= nextAmbientAt && document.visibilityState !== "hidden") {
        launchTo();
        nextAmbientAt = nowMs + (state.celebrating ? 900 : 3200 + Math.random() * 2400);
      }

      // Subtle stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const a = s.alpha * (0.55 + 0.45 * Math.sin(nowMs * s.speed + s.phase));
        ctx.fillStyle = `rgba(245, 244, 240, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft radial flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.alpha -= 0.012;
        if (f.alpha <= 0) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, f.color);
        grad.addColorStop(1, "transparent");
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ascending rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 7) r.trail.shift();

        const dx = r.targetX - r.x;
        const dy = r.targetY - r.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= r.speed + 2) {
          explode(r);
          rockets.splice(i, 1);
          continue;
        }

        r.x += (dx / dist) * r.speed;
        r.y += (dy / dist) * r.speed;

        if (r.trail.length > 1) {
          ctx.strokeStyle = "rgba(232, 196, 118, 0.5)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(r.trail[0].x, r.trail[0].y);
          for (let t = 1; t < r.trail.length; t++) {
            ctx.lineTo(r.trail[t].x, r.trail[t].y);
          }
          ctx.stroke();
        }

        ctx.fillStyle = "#FFF8EA";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Burst streaks
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.px = p.x;
        p.py = p.y;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    }

    function launchSalvo(count = 3, forceSound = false) {
      for (let i = 0; i < count; i++) {
        window.setTimeout(() => launchTo(undefined, undefined, forceSound && i === 0), i * 210);
      }
    }

    function startFinale() {
      stopFinale();
      launchSalvo(4, true);
      finaleInterval = window.setInterval(() => {
        if (running && state.celebrating) {
          launchTo();
        }
      }, 950);
    }

    function stopFinale() {
      if (finaleInterval) {
        window.clearInterval(finaleInterval);
        finaleInterval = null;
      }
    }

    function start() {
      if (running) return;
      running = true;
      resize();
      nextAmbientAt = performance.now() + 900;
      launchSalvo(2, false);
      rafId = window.requestAnimationFrame(render);
    }

    function stop() {
      running = false;
      stopFinale();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      rockets = [];
      particles = [];
      flashes = [];
      ctx.clearRect(0, 0, width, height);
    }

    window.addEventListener("resize", () => {
      if (running) resize();
    });

    return { start, stop, launchTo, launchSalvo, startFinale, stopFinale };
  })();

  // =========================================================================
  // 4. Light-Mode Celebration Confetti (Black, White, International Orange)
  // =========================================================================
  const confetti = (function createConfettiEngine() {
    const ctx = dom.confettiCanvas.getContext("2d");
    const COLORS = ["#121212", "#FF4500", "#FFFFFF", "#121212"];
    const SHAPES = ["rect", "strip", "circle", "diamond"];
    let width = 0;
    let height = 0;
    let particles = [];
    let active = false;
    let rafId = null;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      dom.confettiCanvas.width = Math.floor(width * dpr);
      dom.confettiCanvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnParticle(fromTop) {
      return {
        x: Math.random() * width,
        y: fromTop ? -20 - Math.random() * height * 0.45 : Math.random() * height * 0.4 - 40,
        vx: (Math.random() - 0.5) * 1.15,
        vy: 1.35 + Math.random() * 2.1,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.08,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.02 + Math.random() * 0.025,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
        alpha: 0.88,
      };
    }

    function tick() {
      if (!active) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.55;
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.y > height + 24) particles[i] = spawnParticle(true);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === "rect") {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
        } else if (p.shape === "strip") {
          ctx.fillRect(-p.size * 0.9, -1.5, p.size * 1.8, 3);
        } else if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.36, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.55);
          ctx.lineTo(p.size * 0.45, 0);
          ctx.lineTo(0, p.size * 0.55);
          ctx.lineTo(-p.size * 0.45, 0);
          ctx.closePath();
          ctx.fill();
        }

        if (p.color === "#FFFFFF") {
          ctx.strokeStyle = "#121212";
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    }

    function start() {
      if (active) return;
      active = true;
      resize();
      const count = Math.min(95, Math.max(48, Math.floor(width / 15)));
      particles = Array.from({ length: count }, () => spawnParticle(false));
      tick();
    }

    function stop() {
      active = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, width, height);
    }

    window.addEventListener("resize", () => {
      if (active) resize();
    });

    return { start, stop };
  })();

  // =========================================================================
  // 5. Theme, Audio & Celebration State Coordination
  // =========================================================================
  function syncCelebrationEffects() {
    if (state.celebrating) {
      if (state.theme === "dark") {
        confetti.stop();
        fireworks.startFinale();
        sfx.startCelebrationLoop();
      } else {
        fireworks.stopFinale();
        sfx.stopCelebrationLoop();
        confetti.start();
      }
    } else {
      confetti.stop();
      fireworks.stopFinale();
      sfx.stopCelebrationLoop();
    }
  }

  function applyTheme(themeName) {
    const next = themeName === "dark" ? "dark" : "light";
    state.theme = next;
    document.body.setAttribute("data-theme", next);

    try {
      window.localStorage.setItem("countdown2027_theme", next);
    } catch {
      // Ignore storage error
    }

    const isDark = next === "dark";
    dom.themeLightBtn.classList.toggle("is-active", !isDark);
    dom.themeLightBtn.setAttribute("aria-pressed", String(!isDark));
    dom.themeDarkBtn.classList.toggle("is-active", isDark);
    dom.themeDarkBtn.setAttribute("aria-pressed", String(isDark));

    if (isDark) {
      dom.issueTag.textContent = "MALAM TAHUN BARU 2027 · EDISI KEMBANG API";
      dom.introCopy.textContent =
        "Mode malam Tahun Baru 2027 aktif. Klik area langit kapan saja untuk meluncurkan kembang api beserta efek suaranya.";
      dom.footerHint.textContent = "KLIK LANGIT UNTUK KEMBANG API · TARGET: 2027-01-01 00:00:00";
      fireworks.start();
    } else {
      dom.issueTag.textContent = "EDISI PERGANTIAN TAHUN · 2026 — 2027";
      dom.introCopy.textContent =
        "Penghitung waktu presisi yang disinkronkan secara otomatis dengan jam lokal perangkat Anda menuju tengah malam 1 Januari 2027.";
      dom.footerHint.textContent = "TARGET: 2027-01-01 00:00:00";
      fireworks.stop();
      sfx.stopAll();
    }

    syncCelebrationEffects();
  }

  function updateAudioUI() {
    dom.audioBtn.classList.toggle("is-active", state.audioEnabled);
    dom.audioBtn.setAttribute("aria-pressed", String(state.audioEnabled));
    dom.audioLabel.textContent = state.audioEnabled ? "SFX On" : "SFX Off";
    dom.audioIconOn.classList.toggle("is-hidden", !state.audioEnabled);
    dom.audioIconOff.classList.toggle("is-hidden", state.audioEnabled);
  }

  function setCelebrationMode(enable) {
    if (state.celebrating === enable) return;
    state.celebrating = enable;
    document.body.classList.toggle("is-celebrating", enable);
    syncCelebrationEffects();
  }

  // --- Main Real-Time Tick ---
  function updateClock() {
    const now = new Date();
    const nowMs = now.getTime();

    dom.currentDate.textContent = `${ID_DAYS[now.getDay()]}, ${now.getDate()} ${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    dom.liveClock.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;

    const rawPct = ((nowMs - YEAR_START.getTime()) / YEAR_SPAN_MS) * 100;
    const clampedPct = state.isSimulating ? 100 : Math.min(100, Math.max(0, rawPct));
    dom.progressPct.textContent = `${clampedPct.toFixed(2)}% selesai`;
    dom.progressFill.style.width = `${clampedPct.toFixed(3)}%`;

    const diffMs = TARGET_DATE.getTime() - nowMs;
    if (state.isSimulating || diffMs <= 0) {
      setCelebrationMode(true);
      dom.liveLabel.textContent = state.isSimulating ? "SIMULASI" : "2027 LIVE";
      return;
    }

    setCelebrationMode(false);
    dom.liveLabel.textContent = "LIVE";

    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;

    updateDigitWithTransition(pad2(days), "d");
    updateDigitWithTransition(pad2(hours), "h");
    updateDigitWithTransition(pad2(minutes), "m");
    updateDigitWithTransition(pad2(seconds), "s");
  }

  // --- Event Listeners ---
  dom.themeLightBtn.addEventListener("click", () => applyTheme("light"));
  dom.themeDarkBtn.addEventListener("click", () => applyTheme("dark"));

  dom.audioBtn.addEventListener("click", () => {
    state.audioEnabled = !state.audioEnabled;
    updateAudioUI();

    if (state.audioEnabled) {
      // Automatically switch to Dark Theme so fireworks & audio pair immediately
      if (state.theme !== "dark") {
        applyTheme("dark");
      }
      if (state.celebrating) {
        sfx.startCelebrationLoop();
      } else {
        fireworks.launchSalvo(2, true);
      }
    } else {
      sfx.stopAll();
    }
  });

  dom.launchBtn.addEventListener("click", () => {
    if (state.theme === "dark") {
      fireworks.launchSalvo(3, true);
    }
  });

  dom.fireworksCanvas.addEventListener("click", (e) => {
    if (state.theme !== "dark") return;
    const rect = dom.fireworksCanvas.getBoundingClientRect();
    fireworks.launchTo(e.clientX - rect.left, e.clientY - rect.top, true);
  });

  dom.simBtn.addEventListener("click", () => {
    state.isSimulating = !state.isSimulating;
    dom.simBtn.classList.toggle("is-active", state.isSimulating);
    dom.simBtn.setAttribute("aria-pressed", String(state.isSimulating));
    dom.simBtnLabel.textContent = state.isSimulating ? "Kembali ke Real-Time" : "Simulasi 2027";
    updateClock();
  });

  // --- Initialize ---
  dom.tzReadout.textContent = detectTimezoneLabel();
  let savedTheme = "light";
  try {
    const stored = window.localStorage.getItem("countdown2027_theme");
    if (stored === "dark" || stored === "light") savedTheme = stored;
  } catch {
    // Ignore storage error
  }
  updateAudioUI();
  applyTheme(savedTheme);
  updateClock();
  window.setInterval(updateClock, 250);
})();
