/* ==========================================================================
   COUNTDOWN // 2027 — Swiss Editorial Engine
   - Real-time WIB / WITA / WIT countdown (auto-detected + manual switch)
   - Apple-style rolling digit wheels
   - Fireworks + real MP3 audio SFX trigger ONLY when timer reaches 00:00:00
     (or during "Simulasi 2027") in Dark Theme
   ========================================================================== */

(function () {
  "use strict";

  const ZONES = {
    WIB: {
      code: "WIB",
      utcLabel: "UTC+7",
      offsetMin: 7 * 60,
      targetUtcMs: Date.UTC(2026, 11, 31, 17, 0, 0, 0),
      yearStartUtcMs: Date.UTC(2025, 11, 31, 17, 0, 0, 0),
    },
    WITA: {
      code: "WITA",
      utcLabel: "UTC+8",
      offsetMin: 8 * 60,
      targetUtcMs: Date.UTC(2026, 11, 31, 16, 0, 0, 0),
      yearStartUtcMs: Date.UTC(2025, 11, 31, 16, 0, 0, 0),
    },
    WIT: {
      code: "WIT",
      utcLabel: "UTC+9",
      offsetMin: 9 * 60,
      targetUtcMs: Date.UTC(2026, 11, 31, 15, 0, 0, 0),
      yearStartUtcMs: Date.UTC(2025, 11, 31, 15, 0, 0, 0),
    },
  };

  const AUDIO_SRC = "./assets/fireworks.mp3";
  const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const ID_MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  // DOM References
  const dom = {
    tzBtns: document.querySelectorAll(".tz-btn"),
    tzOffset: document.getElementById("tz-offset"),
    dateLabel: document.getElementById("date-label"),
    clockLabel: document.getElementById("clock-label"),
    currentDate: document.getElementById("current-date"),
    liveClock: document.getElementById("live-clock"),
    celebrationTzStamp: document.getElementById("celebration-tz-stamp"),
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

    fullscreenBtn: document.getElementById("fullscreen-btn"),
    fsLabel: document.getElementById("fs-label"),
    fsIconEnter: document.getElementById("fs-icon-enter"),
    fsIconExit: document.getElementById("fs-icon-exit"),
    countdownStage: document.getElementById("countdown-stage"),

    launchBtn: document.getElementById("launch-btn"),
    simBtn: document.getElementById("sim-btn"),
    simBtnLabel: document.getElementById("sim-btn-label"),
    liveLabel: document.getElementById("live-label"),

    widgetOpenBtn: document.getElementById("widget-open-btn"),
    widgetModal: document.getElementById("widget-modal"),
    widgetBackdrop: document.getElementById("widget-backdrop"),
    widgetCloseBtn: document.getElementById("widget-close-btn"),
    widgetPreviewWrap: document.getElementById("widget-preview-wrap"),
    widgetPreviewFrame: document.getElementById("widget-preview-frame"),
    widgetEmbedCode: document.getElementById("widget-embed-code"),
    widgetCopyEmbed: document.getElementById("widget-copy-embed"),
    widgetCopyUrl: document.getElementById("widget-copy-url"),
    widgetPopoutBtn: document.getElementById("widget-popout-btn"),
    wThemeBtns: document.querySelectorAll(".w-theme-btn"),
    wTzBtns: document.querySelectorAll(".w-tz-btn"),

    fireworksCanvas: document.getElementById("fireworks-canvas"),
    confettiCanvas: document.getElementById("confetti-canvas"),
  };

  const state = {
    tz: "WIB",
    theme: "light",
    audioEnabled: false,
    userMutedManually: false,
    simTargetUtcMs: null,
    celebrating: false,
    lastTickSec: null,
    prevValues: { d: null, h: null, m: null, s: null },
  };

  const secondsBlock = dom.valSeconds ? dom.valSeconds.closest(".time-block-seconds") : null;

  function pad2(value) {
    return String(Math.max(0, Math.floor(value))).padStart(2, "0");
  }

  function detectIndonesianZone() {
    const offsetMin = -new Date().getTimezoneOffset();
    if (offsetMin === 540) return "WIT";
    if (offsetMin === 480) return "WITA";
    return "WIB";
  }

  // =========================================================================
  // 1. Real MP3 Fireworks Audio Controller (Active ONLY on Celebration)
  // =========================================================================
  const sfx = (function createFireworkAudio() {
    const POOL_SIZE = 4;
    const pool = [];
    let poolIndex = 0;
    let lastPlayAt = 0;
    let celebrationLoop = null;
    let audioCtx = null;

    for (let i = 0; i < POOL_SIZE; i++) {
      const el = new Audio(AUDIO_SRC);
      el.preload = "auto";
      pool.push(el);
    }

    function ensureAudioContext() {
      if (!audioCtx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (Ctor) audioCtx = new Ctor();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playCountdownTick(secondsLeft) {
      if (!state.audioEnabled) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const isFinalThree = secondsLeft <= 3;
      const freqMap = { 3: 880, 2: 987.77, 1: 1174.66 };
      const freq = isFinalThree ? freqMap[secondsLeft] : 659.25;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isFinalThree ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);

      const peak = isFinalThree ? 0.16 : 0.11;
      const dur = isFinalThree ? 0.22 : 0.14;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playMidnightChime() {
      if (!state.audioEnabled) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;

      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = ctx.currentTime + idx * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.95);
      });
    }

    function playBurst(force = false) {
      if (!state.audioEnabled || state.theme !== "dark" || !state.celebrating) return;
      const now = performance.now();
      if (!force && now - lastPlayAt < 1100) return;
      lastPlayAt = now;

      const audio = pool[poolIndex];
      poolIndex = (poolIndex + 1) % POOL_SIZE;

      try {
        audio.pause();
        const offsets = [0, 0.9, 1.8, 2.7];
        audio.currentTime = force ? 0 : offsets[Math.floor(Math.random() * offsets.length)];
        audio.volume = force ? 0.82 : 0.55 + Math.random() * 0.2;
        audio.play().catch(() => {});
      } catch {
        // Ignore playback errors before user gesture
      }
    }

    function startCelebrationLoop() {
      if (!state.audioEnabled || state.theme !== "dark" || !state.celebrating) return;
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

    return {
      ensureAudioContext,
      playCountdownTick,
      playMidnightChime,
      playBurst,
      startCelebrationLoop,
      stopCelebrationLoop,
      stopAll,
    };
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
  // 3. Dark-Mode Fireworks Engine (Triggers ONLY on 00:00:00 / Celebration)
  // =========================================================================
  const fireworks = (function createFireworksEngine() {
    const ctx = dom.fireworksCanvas.getContext("2d");
    const PALETTE = ["#FF4500", "#F5F4F0", "#E8C476", "#FF7847", "#FFF8EA"];
    const SHELLS = ["chrysanthemum", "willow", "ring"];

    let width = 0;
    let height = 0;
    let running = false;
    let rafId = null;
    let nextLaunchAt = 0;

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

      if (nowMs >= nextLaunchAt && document.visibilityState !== "hidden") {
        launchTo();
        nextLaunchAt = nowMs + 750 + Math.random() * 650;
      }

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const a = s.alpha * (0.55 + 0.45 * Math.sin(nowMs * s.speed + s.phase));
        ctx.fillStyle = `rgba(245, 244, 240, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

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

    function launchSalvo(count = 4, forceSound = false) {
      for (let i = 0; i < count; i++) {
        window.setTimeout(() => launchTo(undefined, undefined, forceSound && i === 0), i * 190);
      }
    }

    function start() {
      if (running) return;
      running = true;
      resize();
      nextLaunchAt = performance.now() + 650;
      launchSalvo(4, true);
      rafId = window.requestAnimationFrame(render);
    }

    function stop() {
      running = false;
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

    return { start, stop, launchTo, launchSalvo };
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
  // 5. Timezone, Theme, Audio & Celebration State Coordination
  // =========================================================================
  function updateCopyAndHints() {
    const z = ZONES[state.tz];
    dom.tzOffset.textContent = z.utcLabel;
    dom.dateLabel.textContent = `Tanggal (${z.code})`;
    dom.clockLabel.textContent = `Jam Sekarang (${z.code})`;
    dom.celebrationTzStamp.textContent = `01.01.2027 · 00:00:00 ${z.code}`;

    if (state.theme === "dark") {
      dom.issueTag.textContent = `MALAM TAHUN BARU 2027 · ${z.code} (${z.utcLabel})`;
      dom.introCopy.textContent = state.celebrating
        ? "Selamat Tahun Baru 2027! Klik area langit kapan saja untuk meluncurkan kembang api tambahan."
        : `Mode malam Tahun Baru 2027 aktif (${z.code}). Kembang api dan efek suara akan otomatis menyala saat hitung mundur mencapai 00:00:00.`;
      dom.footerHint.textContent = state.celebrating
        ? `KLIK LANGIT UNTUK KEMBANG API · 01 JAN 2027 ${z.code}`
        : `KEMBANG API & SFX AKTIF SAAT 00:00:00 ${z.code}`;
    } else {
      dom.issueTag.textContent = `EDISI PERGANTIAN TAHUN · 2026 — 2027 (${z.code})`;
      dom.introCopy.textContent =
        `Penghitung waktu presisi yang disinkronkan real-time untuk zona waktu ${z.code} (${z.utcLabel}) menuju 1 Januari 2027 pukul 00:00:00.`;
      dom.footerHint.textContent = `TARGET: 2027-01-01 00:00:00 ${z.code} (${z.utcLabel})`;
    }
  }

  function syncCelebrationEffects() {
    if (state.celebrating) {
      if (state.theme === "dark") {
        confetti.stop();
        fireworks.start();
        sfx.startCelebrationLoop();
      } else {
        fireworks.stop();
        sfx.stopAll();
        confetti.start();
      }
    } else {
      confetti.stop();
      fireworks.stop();
      sfx.stopAll();
    }
    updateCopyAndHints();
  }

  function applyTimezone(tzKey) {
    if (!ZONES[tzKey]) return;
    state.tz = tzKey;
    try {
      window.localStorage.setItem("countdown2027_tz", tzKey);
    } catch {
      // Ignore storage error
    }

    dom.tzBtns.forEach((btn) => {
      const active = btn.getAttribute("data-tz") === tzKey;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    updateCopyAndHints();
    updateClock();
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
    if (enable) {
      sfx.playMidnightChime();
    }
    syncCelebrationEffects();
  }

  // --- Main Real-Time Tick (Locked to Selected WIB / WITA / WIT) ---
  function updateClock() {
    const z = ZONES[state.tz];
    const nowUtcMs = Date.now();
    const shifted = new Date(nowUtcMs + z.offsetMin * 60000);

    dom.currentDate.textContent =
      `${ID_DAYS[shifted.getUTCDay()]}, ${shifted.getUTCDate()} ${ID_MONTHS[shifted.getUTCMonth()]} ${shifted.getUTCFullYear()}`;
    dom.liveClock.textContent =
      `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}:${pad2(shifted.getUTCSeconds())}`;

    const isSim = state.simTargetUtcMs !== null;
    const activeTargetMs = isSim ? state.simTargetUtcMs : z.targetUtcMs;
    const diffMs = activeTargetMs - nowUtcMs;

    const yearSpan = z.targetUtcMs - z.yearStartUtcMs;
    const rawPct = ((nowUtcMs - z.yearStartUtcMs) / yearSpan) * 100;
    const clampedPct = diffMs <= 0 ? 100 : Math.min(100, Math.max(0, rawPct));
    dom.progressPct.textContent = `${clampedPct.toFixed(2)}% selesai`;
    dom.progressFill.style.width = `${clampedPct.toFixed(3)}%`;

    if (diffMs <= 0) {
      if (secondsBlock) secondsBlock.classList.remove("is-final-ten");
      state.lastTickSec = null;
      setCelebrationMode(true);
      dom.liveLabel.textContent = isSim ? "SIMULASI" : "2027 LIVE";
      return;
    }

    setCelebrationMode(false);
    dom.liveLabel.textContent = isSim ? "SIMULASI 10S" : "LIVE";

    const totalSec = Math.ceil(diffMs / 1000);
    const displaySec = Math.floor(diffMs / 1000);
    const days = Math.floor(displaySec / 86400);
    const hours = Math.floor((displaySec % 86400) / 3600);
    const minutes = Math.floor((displaySec % 3600) / 60);
    const seconds = displaySec % 60;

    updateDigitWithTransition(pad2(days), "d");
    updateDigitWithTransition(pad2(hours), "h");
    updateDigitWithTransition(pad2(minutes), "m");
    updateDigitWithTransition(pad2(seconds), "s");

    if (totalSec <= 10 && totalSec >= 1) {
      if (secondsBlock) secondsBlock.classList.add("is-final-ten");
      if (state.lastTickSec !== totalSec) {
        state.lastTickSec = totalSec;
        sfx.playCountdownTick(totalSec);
      }
    } else {
      if (secondsBlock) secondsBlock.classList.remove("is-final-ten");
      state.lastTickSec = null;
    }
  }

  // --- Event Listeners ---
  dom.tzBtns.forEach((btn) => {
    btn.addEventListener("click", () => applyTimezone(btn.getAttribute("data-tz")));
  });

  dom.themeLightBtn.addEventListener("click", () => applyTheme("light"));
  dom.themeDarkBtn.addEventListener("click", () => applyTheme("dark"));

  dom.audioBtn.addEventListener("click", () => {
    state.audioEnabled = !state.audioEnabled;
    state.userMutedManually = !state.audioEnabled;
    updateAudioUI();

    if (state.audioEnabled) {
      sfx.ensureAudioContext();
      sfx.playCountdownTick(10);
      if (state.celebrating && state.theme === "dark") {
        sfx.startCelebrationLoop();
      }
    } else {
      sfx.stopAll();
    }
  });

  dom.launchBtn.addEventListener("click", () => {
    if (state.theme === "dark" && state.celebrating) {
      fireworks.launchSalvo(3, true);
    }
  });

  dom.fireworksCanvas.addEventListener("click", (e) => {
    if (state.theme !== "dark" || !state.celebrating) return;
    const rect = dom.fireworksCanvas.getBoundingClientRect();
    fireworks.launchTo(e.clientX - rect.left, e.clientY - rect.top, true);
  });

  dom.simBtn.addEventListener("click", () => {
    const isStarting = state.simTargetUtcMs === null;
    if (isStarting) {
      state.simTargetUtcMs = Date.now() + 10200;
      state.lastTickSec = null;
      if (!state.userMutedManually) {
        state.audioEnabled = true;
        updateAudioUI();
        sfx.ensureAudioContext();
      }
    } else {
      state.simTargetUtcMs = null;
      state.lastTickSec = null;
    }

    dom.simBtn.classList.toggle("is-active", isStarting);
    dom.simBtn.setAttribute("aria-pressed", String(isStarting));
    dom.simBtnLabel.textContent = isStarting ? "Kembali ke Real-Time" : "Simulasi 2027";
    updateClock();
  });

  // --- Fullscreen Countdown Focus Mode ---
  function getNativeFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function setFullscreenUI(isFull) {
    document.body.classList.toggle("is-fullscreen", isFull);
    dom.fullscreenBtn.classList.toggle("is-active", isFull);
    dom.fullscreenBtn.setAttribute("aria-pressed", String(isFull));
    dom.fsLabel.textContent = isFull ? "Keluar" : "Penuh";
    dom.fsIconEnter.classList.toggle("is-hidden", isFull);
    dom.fsIconExit.classList.toggle("is-hidden", !isFull);

    if (isFull && dom.countdownStage) {
      window.requestAnimationFrame(() => {
        dom.countdownStage.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }

  function toggleFullscreen() {
    const isCurrentlyFull = Boolean(getNativeFullscreenElement()) || document.body.classList.contains("is-fullscreen");
    if (!isCurrentlyFull) {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      setFullscreenUI(true);
      if (req) {
        try {
          const p = req.call(el);
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch {
          // Keep CSS fullscreen fallback active
        }
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (getNativeFullscreenElement() && exit) {
        try {
          const p = exit.call(document);
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch {
          // Fallback below
        }
      }
      setFullscreenUI(false);
    }
  }

  dom.fullscreenBtn.addEventListener("click", toggleFullscreen);

  document.addEventListener("fullscreenchange", () => {
    setFullscreenUI(Boolean(getNativeFullscreenElement()));
  });
  document.addEventListener("webkitfullscreenchange", () => {
    setFullscreenUI(Boolean(getNativeFullscreenElement()));
  });

  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    const isWidgetOpen = dom.widgetModal && !dom.widgetModal.classList.contains("is-hidden");
    if (e.key === "Escape" && isWidgetOpen) {
      setWidgetModalOpen(false);
      return;
    }
    if (isWidgetOpen) return;
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key === "Escape" && !getNativeFullscreenElement() && document.body.classList.contains("is-fullscreen")) {
      setFullscreenUI(false);
    }
  });

  // --- Widget Builder & Mini-Window Controller ---
  const widgetState = {
    theme: "light",
    tz: "WIB",
  };

  function getWidgetUrl(absolute = true) {
    const rel = `./widget.html?theme=${encodeURIComponent(widgetState.theme)}&tz=${encodeURIComponent(widgetState.tz)}`;
    if (!absolute) return rel;
    try {
      return new URL(rel, window.location.href).href;
    } catch {
      return rel;
    }
  }

  function getWidgetEmbedSnippet() {
    const src = getWidgetUrl(true);
    return `<iframe src="${src}" width="520" height="190" style="border:0;max-width:100%;overflow:hidden;" loading="lazy" title="Widget Hitung Mundur Tahun Baru 2027"></iframe>`;
  }

  function refreshWidgetBuilder() {
    if (!dom.widgetModal) return;

    dom.wThemeBtns.forEach((btn) => {
      const active = btn.getAttribute("data-wtheme") === widgetState.theme;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    dom.wTzBtns.forEach((btn) => {
      const active = btn.getAttribute("data-wtz") === widgetState.tz;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (dom.widgetPreviewWrap) {
      dom.widgetPreviewWrap.classList.toggle("is-checker", widgetState.theme === "transparent");
    }

    if (dom.widgetPreviewFrame) {
      const nextRel = getWidgetUrl(false);
      if (dom.widgetPreviewFrame.getAttribute("src") !== nextRel) {
        dom.widgetPreviewFrame.setAttribute("src", nextRel);
      }
    }

    if (dom.widgetEmbedCode) {
      dom.widgetEmbedCode.textContent = getWidgetEmbedSnippet();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {
      // Ignore copy fallback failure
    }
    document.body.removeChild(ta);
  }

  function copyTextWithFeedback(text, button, doneLabel) {
    const originalLabel = button.dataset.origLabel || button.textContent;
    button.dataset.origLabel = originalLabel;

    const showDone = () => {
      button.textContent = doneLabel;
      window.clearTimeout(button._copyTimer);
      button._copyTimer = window.setTimeout(() => {
        button.textContent = originalLabel;
      }, 1800);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showDone).catch(() => {
        fallbackCopy(text);
        showDone();
      });
    } else {
      fallbackCopy(text);
      showDone();
    }
  }

  function setWidgetModalOpen(open) {
    if (!dom.widgetModal) return;
    if (open) {
      widgetState.theme = state.theme;
      widgetState.tz = state.tz;
      refreshWidgetBuilder();
      dom.widgetModal.classList.remove("is-hidden");
      document.body.style.overflow = "hidden";
    } else {
      dom.widgetModal.classList.add("is-hidden");
      document.body.style.overflow = "";
    }
  }

  if (dom.widgetOpenBtn) {
    dom.widgetOpenBtn.addEventListener("click", () => setWidgetModalOpen(true));
  }
  if (dom.widgetCloseBtn) {
    dom.widgetCloseBtn.addEventListener("click", () => setWidgetModalOpen(false));
  }
  if (dom.widgetBackdrop) {
    dom.widgetBackdrop.addEventListener("click", () => setWidgetModalOpen(false));
  }

  dom.wThemeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      widgetState.theme = btn.getAttribute("data-wtheme") || "light";
      refreshWidgetBuilder();
    });
  });

  dom.wTzBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      widgetState.tz = btn.getAttribute("data-wtz") || "WIB";
      refreshWidgetBuilder();
    });
  });

  if (dom.widgetCopyEmbed) {
    dom.widgetCopyEmbed.addEventListener("click", () => {
      copyTextWithFeedback(getWidgetEmbedSnippet(), dom.widgetCopyEmbed, "Kode Tersalin");
    });
  }

  if (dom.widgetCopyUrl) {
    dom.widgetCopyUrl.addEventListener("click", () => {
      copyTextWithFeedback(getWidgetUrl(true), dom.widgetCopyUrl, "URL Tersalin");
    });
  }

  if (dom.widgetPopoutBtn) {
    dom.widgetPopoutBtn.addEventListener("click", () => {
      const url = getWidgetUrl(false);
      window.open(url, "countdown2027_widget", "width=560,height=210,menubar=no,toolbar=no,location=no,status=no");
    });
  }

  // --- Initialize ---
  let initialTz = detectIndonesianZone();
  let initialTheme = "light";
  try {
    const savedTz = window.localStorage.getItem("countdown2027_tz");
    if (savedTz && ZONES[savedTz]) initialTz = savedTz;
    const savedTheme = window.localStorage.getItem("countdown2027_theme");
    if (savedTheme === "dark" || savedTheme === "light") initialTheme = savedTheme;
  } catch {
    // Ignore storage error
  }

  updateAudioUI();
  applyTimezone(initialTz);
  applyTheme(initialTheme);
  updateClock();
  window.setInterval(updateClock, 250);
})();
