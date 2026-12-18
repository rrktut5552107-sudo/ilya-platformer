/* ============================================================
   ИЛЬЯ И КОРОЛЬ СЛАЙМОВ — платформер в стиле Roblox
   Чистый JavaScript + Canvas 2D. Без сборки и зависимостей.
   ============================================================ */
(() => {
  'use strict';

  // ------------------------------------------------------------
  // DOM
  // ------------------------------------------------------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const heartsEl = document.getElementById('hearts');
  const healthFill = document.getElementById('health-fill');
  const coinsEl = document.getElementById('coins');
  const hudCoinsEl = document.getElementById('hud-coins');
  const scoreEl = document.getElementById('score');
  const timerEl = document.getElementById('timer');
  const levelNumEl = document.getElementById('level-num');
  const levelNameEl = document.getElementById('level-name');
  const playerLevelEl = document.getElementById('player-level');
  const bossBar = document.getElementById('boss-bar');
  const bossFill = document.getElementById('boss-fill');
  const bossHpText = document.getElementById('boss-hp-text');
  const toastEl = document.getElementById('toast');
  const pauseBtn = document.getElementById('pause-btn');
  const soundBtn = document.getElementById('sound-btn');
  const rotateHint = document.getElementById('rotate-hint');

  // ------------------------------------------------------------
  // Константы
  // ------------------------------------------------------------
  const TAU = Math.PI * 2;
  const VIEW_H = 720;
  const GROUND_Y = 620;
  const PLAYER_W = 42;
  const PLAYER_H = 96;
  const GRAVITY = 2300;
  const MOVE_SPEED = 350;
  const JUMP_SPEED = 860;
  const MAX_FALL = 1250;
  const BOUNCE_SPEED = 1150;
  const FONT = '"Segoe UI", "Trebuchet MS", Arial, sans-serif';
  const FONT_DISPLAY = '"Arial Black", "Segoe UI Black", "Trebuchet MS", Arial, sans-serif';

  // ------------------------------------------------------------
  // Состояние
  // ------------------------------------------------------------
  let state = 'start';           // start | playing | paused | levelcomplete | dead | victory
  let levelDefs = [];
  let levelIndex = 0;
  let level = null;
  let player = null;
  let boss = null;
  let checkpoint = { x: 96, surfaceY: GROUND_Y };
  let cam = { x: 0, shake: 0 };
  let worldTime = 0;
  let levelTime = 0;
  let totalTime = 0;
  let totalScore = 0;
  let totalCoins = 0;
  let levelStartScore = 0;
  let levelStartCoins = 0;
  let levelStartTotalTime = 0;
  let levelBonus = 0;
  let jumpBuffer = 0;
  let toastTimer = 0;
  let soundOn = true;
  let isTouch = false;
  let particles = [];
  let keys = { left: false, right: false, jump: false };

  const heroImg = new Image();
  let heroReady = false;
  heroImg.onload = () => { heroReady = true; };
  heroImg.src = 'ilya.png';

  let cssW = 1280, cssH = 720, dpr = 1, scale = 1, viewW = 1280;

  // ------------------------------------------------------------
  // Утилиты
  // ------------------------------------------------------------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
  const rand = (a, b) => a + Math.random() * (b - a);
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const formatTime = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  // ------------------------------------------------------------
  // Звук (WebAudio, всё синтезируется на лету)
  // ------------------------------------------------------------
  const Sound = (() => {
    let ac = null, master = null, musicGain = null;
    let musicTimer = null, musicStep = 0, nextNote = 0, musicOn = false;

    function ensure() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = soundOn ? 0.5 : 0;
        master.connect(ac.destination);
        musicGain = ac.createGain();
        musicGain.gain.value = 0.16;
        musicGain.connect(master);
      }
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) { /* ignore */ } }
      return true;
    }

    function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = null, dest = null) {
      if (!soundOn || !ensure()) return;
      try {
        const t = ac.currentTime + when;
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = type;
        o.frequency.setValueAtTime(Math.max(20, freq), t);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(dest || master);
        o.start(t);
        o.stop(t + dur + 0.04);
      } catch (e) { /* звук не критичен для игры */ }
    }

    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const MELODY = [
      72, 76, 79, 76, 84, 79, 76, 79,
      74, 77, 81, 77, 86, 81, 77, 74,
      76, 79, 83, 79, 84, 83, 79, 76,
      77, 81, 84, 81, 79, 76, 74, 72
    ];
    const BASS = [48, 55, 50, 57, 52, 59, 53, 55];
    const STEP = 60 / 128 / 2;

    function scheduleMusic() {
      if (!musicOn || !ac) return;
      if (nextNote < ac.currentTime - 0.4) nextNote = ac.currentTime + 0.06;
      while (nextNote < ac.currentTime + 0.3) {
        const delay = Math.max(0, nextNote - ac.currentTime);
        const m = MELODY[musicStep % MELODY.length];
        tone(hz(m), STEP * 1.7, 'square', 0.055, delay, null, musicGain);
        if (musicStep % 4 === 0) {
          const b = BASS[Math.floor(musicStep / 4) % BASS.length];
          tone(hz(b), STEP * 3.4, 'triangle', 0.16, delay, null, musicGain);
        }
        nextNote += STEP;
        musicStep = (musicStep + 1) % MELODY.length;
      }
    }

    function startMusic() {
      if (!ensure() || musicOn) return;
      musicOn = true;
      musicStep = 0;
      nextNote = ac.currentTime + 0.08;
      clearInterval(musicTimer);
      musicTimer = setInterval(scheduleMusic, 60);
    }
    function stopMusic() {
      musicOn = false;
      clearInterval(musicTimer);
      musicTimer = null;
    }

    return {
      ensure, startMusic, stopMusic,
      setVolume(on) { if (master) master.gain.value = on ? 0.5 : 0; },
      jump() { tone(310, 0.16, 'square', 0.10, 0, 660); },
      coin() { tone(988, 0.07, 'sine', 0.17); tone(1319, 0.16, 'sine', 0.15, 0.065); },
      heart() { tone(660, 0.09, 'sine', 0.17); tone(880, 0.09, 'sine', 0.17, 0.08); tone(1100, 0.2, 'sine', 0.15, 0.16); },
      stomp() { tone(220, 0.13, 'square', 0.16, 0, 90); tone(620, 0.07, 'triangle', 0.16); },
      hurt() { tone(230, 0.3, 'sawtooth', 0.14, 0, 70); },
      death() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.2, 'sawtooth', 0.12, i * 0.14, f * 0.8)); },
      checkpoint() { [523, 659, 784].forEach((f, i) => tone(f, 0.15, 'triangle', 0.15, i * 0.075)); },
      crumble() { tone(150, 0.18, 'square', 0.08, 0, 70); },
      bossRoar() { tone(110, 0.5, 'sawtooth', 0.18, 0, 70); tone(160, 0.45, 'square', 0.08, 0.05, 90); },
      bossJump() { tone(120, 0.28, 'sawtooth', 0.13, 0, 240); },
      bossLand() { tone(85, 0.35, 'sine', 0.3, 0, 38); tone(140, 0.15, 'square', 0.08, 0, 60); },
      bossHit() { tone(190, 0.18, 'square', 0.18, 0, 85); tone(760, 0.1, 'triangle', 0.15, 0.02, 1300); },
      bossDie() { [400, 320, 250, 180, 120].forEach((f, i) => tone(f, 0.16, 'square', 0.14, i * 0.09, f * 0.6)); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.17, 0.55 + i * 0.11)); },
      levelClear() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.17, i * 0.11)); tone(1568, 0.5, 'sine', 0.13, 0.46); },
      victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.24, 'triangle', 0.18, i * 0.13)); tone(1568, 0.7, 'sine', 0.14, 0.95); },
      ui() { tone(700, 0.06, 'triangle', 0.12); }
    };
  })();

  // ------------------------------------------------------------
  // Частицы
  // ------------------------------------------------------------
  function spawnParticles(x, y, color, count, opts = {}) {
    const speed = opts.speed ?? 220;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(0.25, 1) * speed;
      const life = rand(0.35, 0.8) * (opts.life ?? 1);
      particles.push({
        kind: 'dot', x, y,
        vx: Math.cos(a) * sp + (opts.vx ?? 0),
        vy: Math.sin(a) * sp - (opts.up ?? speed * 0.5),
        gravity: opts.gravity ?? 900,
        life, maxLife: life,
        size: rand(0.6, 1.3) * (opts.size ?? 5),
        color, square: !!opts.square
      });
    }
    if (particles.length > 320) particles.splice(0, particles.length - 320);
  }

  function spawnText(x, y, text, color) {
    particles.push({ kind: 'text', x, y, vx: 0, vy: -80, gravity: 0, life: 0.9, maxLife: 0.9, text, color });
  }

  function updateParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
  }

  // ------------------------------------------------------------
  // Конструкторы уровней
  // ------------------------------------------------------------
  const pl = (x, y, w, h, type, extra = {}) => Object.assign({ x, y, w, h, type }, extra);
  const cp = (x, y = GROUND_Y) => ({ x, y });

  function rowCoins(arr, x, y, n, gap = 40) {
    for (let i = 0; i < n; i++) arr.push({ x: x + i * gap, y, r: 14, taken: false, phase: i * 0.6 });
  }
  function arcCoins(arr, x, y, n, gap = 40, rise = 34) {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      arr.push({ x: x + i * gap, y: y - Math.sin(Math.PI * k) * rise, r: 14, taken: false, phase: i * 0.6 });
    }
  }
  function makeSlime(x, minX, maxX, baseY, kind = 'green', speed = 88) {
    const w = kind === 'mini' ? 48 : 46;
    const h = kind === 'mini' ? 40 : 38;
    return { x, y: baseY - h, w, h, minX, maxX, baseY, kind, speed, dir: 1, dead: false, phase: 0, deadT: 0 };
  }
  function makeMoving(x, y, w, axis, amp, speed, phase = 0) {
    return { x, y, w, h: 24, type: 'moving', baseX: x, baseY: y, axis, amp, speed, phase };
  }
  function makeGoal(x, y, locked = false) {
    return { x, y, w: 84, open: !locked };
  }

  function buildLevels() {
    let l1, l2, l3;
    // ================= УРОВЕНЬ 1: ЗЕЛЁНЫЕ ХОЛМЫ =================
    {
      const platforms = [
        pl(0, 620, 900, 170, 'grass'), pl(1010, 620, 490, 170, 'grass'),
        pl(1630, 620, 470, 170, 'grass'), pl(2250, 620, 650, 170, 'grass'),
        pl(3040, 620, 500, 170, 'grass'), pl(3670, 620, 570, 170, 'grass'),
        pl(4380, 620, 1020, 170, 'grass')
      ];
      const moving = [
        makeMoving(1520, 500, 92, 'y', 50, 2.0, 0)
      ];
      const floats = [
        [480, 500, 150], [700, 420, 130],
        [1120, 500, 150], [1350, 410, 120],
        [1700, 500, 140], [1900, 410, 130],
        [2350, 500, 150], [2560, 420, 130],
        [3120, 500, 140], [3320, 420, 130],
        [3740, 500, 130], [3930, 410, 130], [4100, 320, 120],
        [4530, 500, 140]
      ];
      floats.forEach(([x, y, w]) => platforms.push(pl(x, y, w, 28, 'grass')));
      platforms.push(...moving);

      const coins = [];
      arcCoins(coins, 210, 550, 5, 42, 38);
      rowCoins(coins, 505, 466, 3, 40);
      rowCoins(coins, 720, 386, 3, 38);
      arcCoins(coins, 912, 520, 3, 40, 40);
      rowCoins(coins, 1155, 466, 3, 40);
      rowCoins(coins, 1382, 376, 2, 36);
      rowCoins(coins, 1540, 402, 2, 40);
      rowCoins(coins, 1725, 466, 3, 40);
      rowCoins(coins, 1926, 376, 3, 34);
      arcCoins(coins, 2112, 520, 3, 42, 42);
      rowCoins(coins, 2375, 466, 3, 40);
      rowCoins(coins, 2586, 386, 3, 36);
      arcCoins(coins, 2912, 520, 3, 42, 40);
      rowCoins(coins, 3140, 466, 3, 36);
      rowCoins(coins, 3345, 386, 3, 36);
      arcCoins(coins, 3552, 520, 3, 42, 40);
      rowCoins(coins, 3755, 466, 3, 36);
      rowCoins(coins, 3950, 376, 3, 36);
      rowCoins(coins, 4125, 286, 3, 32);
      arcCoins(coins, 4252, 520, 3, 42, 42);
      rowCoins(coins, 4555, 466, 3, 40);
      rowCoins(coins, 4880, 558, 4, 44);

      const slimes = [
        makeSlime(1180, 1140, 1420, 620, 'green', 85),
        makeSlime(1760, 1700, 2020, 620, 'green', 92),
        makeSlime(2520, 2420, 2810, 620, 'green', 100),
        makeSlime(3180, 3120, 3460, 620, 'green', 95),
        makeSlime(4700, 4600, 5120, 620, 'green', 105)
      ];

      l1 = {
        id: 'hills', name: 'Зелёные холмы', width: 5400, spawnX: 110,
        platforms, coins, slimes,
        hazards: [],
        hearts: [{ x: 2682, y: 384, w: 26, h: 26, taken: false }],
        checkpoints: [cp(110), cp(1075), cp(2300), cp(3090), cp(3720), cp(4420)],
        decor: [],
        boss: null, goal: makeGoal(5200, GROUND_Y), arena: null
      };
    }
    // ================= УРОВЕНЬ 2: ЛЕДЯНАЯ КРЕПОСТЬ =================
    {
      const platforms = [
        pl(0, 620, 760, 170, 'ice'), pl(900, 620, 480, 170, 'ice'),
        pl(1540, 620, 420, 170, 'ice'), pl(2110, 620, 490, 170, 'ice'),
        pl(2770, 620, 470, 170, 'ice'), pl(3390, 620, 510, 170, 'ice'),
        pl(4080, 620, 500, 170, 'ice'), pl(4730, 620, 1070, 170, 'ice')
      ];
      const floats = [
        [420, 500, 140], [640, 415, 120], [1000, 470, 130],
        [1580, 500, 140], [1780, 420, 130],
        [2160, 500, 140], [2370, 415, 130], [2520, 330, 100],
        [2830, 500, 140], [3040, 415, 130],
        [3440, 500, 130], [3630, 415, 130], [3800, 335, 110],
        [4150, 490, 120], [4360, 400, 130],
        [5350, 500, 140]
      ];
      floats.forEach(([x, y, w]) => platforms.push(pl(x, y, w, 26, 'ice')));
      platforms.push(
        makeMoving(1400, 510, 100, 'x', 42, 1.8, 0),
        makeMoving(2635, 500, 100, 'x', 42, 1.7, 1.2),
        makeMoving(3940, 500, 100, 'y', 50, 2.2, 0.4)
      );

      const coins = [];
      arcCoins(coins, 200, 550, 5, 42, 38);
      rowCoins(coins, 445, 466, 3, 36);
      rowCoins(coins, 662, 381, 2, 34);
      arcCoins(coins, 774, 520, 3, 40, 40);
      rowCoins(coins, 1020, 436, 3, 36);
      rowCoins(coins, 1430, 438, 2, 26);
      rowCoins(coins, 1600, 466, 3, 35);
      rowCoins(coins, 1800, 386, 3, 34);
      arcCoins(coins, 1972, 520, 3, 42, 42);
      rowCoins(coins, 2180, 466, 3, 35);
      rowCoins(coins, 2390, 381, 3, 35);
      rowCoins(coins, 2540, 296, 2, 30);
      rowCoins(coins, 2662, 440, 2, 26);
      rowCoins(coins, 2850, 466, 3, 35);
      rowCoins(coins, 3060, 381, 3, 35);
      arcCoins(coins, 3253, 520, 3, 42, 42);
      rowCoins(coins, 3460, 466, 3, 35);
      rowCoins(coins, 3650, 381, 3, 35);
      rowCoins(coins, 3820, 301, 2, 28);
      rowCoins(coins, 3970, 430, 2, 30);
      rowCoins(coins, 4170, 456, 3, 35);
      rowCoins(coins, 4380, 366, 3, 35);
      arcCoins(coins, 4592, 520, 3, 42, 42);
      rowCoins(coins, 5370, 466, 3, 35);
      rowCoins(coins, 5540, 558, 3, 44);

      const slimes = [
        makeSlime(1160, 1158, 1340, 620, 'ice', 105),
        makeSlime(2300, 2260, 2540, 620, 'ice', 112),
        makeSlime(3080, 3070, 3200, 620, 'ice', 95),
        makeSlime(3560, 3560, 3820, 620, 'ice', 118),
        makeSlime(4900, 4900, 5230, 620, 'ice', 120)
      ];

      const hazards = [
        { x: 1080, y: GROUND_Y - 26, w: 72, h: 26, type: 'spikes' },
        { x: 1700, y: GROUND_Y - 26, w: 72, h: 26, type: 'spikes' },
        { x: 2960, y: GROUND_Y - 26, w: 96, h: 26, type: 'spikes' },
        { x: 4820, y: GROUND_Y - 26, w: 48, h: 26, type: 'spikes' }
      ];

      l2 = {
        id: 'ice', name: 'Ледяная крепость', width: 5800, spawnX: 110,
        platforms, coins, slimes, hazards,
        hearts: [
          { x: 2598, y: 294, w: 26, h: 26, taken: false },
          { x: 3884, y: 297, w: 26, h: 26, taken: false }
        ],
        checkpoints: [cp(110), cp(940), cp(1880), cp(2130), cp(2795), cp(3420), cp(4110), cp(4760)],
        decor: [],
        boss: null, goal: makeGoal(5560, GROUND_Y), arena: null
      };
    }
    // ================= УРОВЕНЬ 3: ЗАМОК КОРОЛЯ СЛАЙМОВ =================
    {
      const platforms = [
        pl(0, 620, 700, 170, 'castle'), pl(830, 620, 470, 170, 'castle'),
        pl(1450, 620, 450, 170, 'castle'), pl(2070, 620, 490, 170, 'castle'),
        pl(2720, 620, 440, 170, 'castle'), pl(3340, 620, 560, 170, 'castle'),
        pl(4070, 620, 450, 170, 'castle'), pl(4520, 620, 1280, 170, 'bossfloor')
      ];
      const floats = [
        [400, 500, 140], [600, 415, 100],
        [900, 500, 130], [1100, 415, 120],
        [1480, 490, 130], [1700, 400, 130],
        [2130, 500, 140], [2340, 415, 130], [2500, 330, 100],
        [2770, 500, 140], [2980, 415, 130],
        [3390, 500, 140], [3580, 415, 130], [3760, 335, 110],
        [4160, 490, 130], [4360, 400, 130]
      ];
      floats.forEach(([x, y, w]) => platforms.push(pl(x, y, w, 28, 'castle')));
      platforms.push(
        makeMoving(1330, 505, 94, 'y', 45, 2.0, 0),
        makeMoving(2590, 500, 96, 'x', 38, 1.8, 0.8),
        makeMoving(3925, 500, 96, 'y', 45, 2.0, 0.3),
        // Ворота арены (появляются при начале боя) и правая стена
        pl(4520, 300, 32, 320, 'gate', { gate: true, active: false }),
        pl(5768, 260, 32, 360, 'castle'),
        // Декоративные колонны замка
        pl(4830, 380, 42, 240, 'pillar', { noCollide: true }),
        pl(5130, 380, 42, 240, 'pillar', { noCollide: true }),
        pl(5420, 380, 42, 240, 'pillar', { noCollide: true })
      );

      const coins = [];
      arcCoins(coins, 200, 550, 5, 42, 38);
      rowCoins(coins, 422, 466, 3, 36);
      rowCoins(coins, 618, 381, 2, 32);
      arcCoins(coins, 712, 520, 3, 40, 40);
      rowCoins(coins, 925, 466, 3, 35);
      rowCoins(coins, 1120, 381, 3, 35);
      rowCoins(coins, 1348, 438, 2, 26);
      rowCoins(coins, 1500, 456, 3, 35);
      rowCoins(coins, 1722, 366, 3, 34);
      arcCoins(coins, 1912, 520, 3, 42, 42);
      rowCoins(coins, 2150, 466, 3, 35);
      rowCoins(coins, 2360, 381, 3, 35);
      rowCoins(coins, 2518, 296, 2, 28);
      rowCoins(coins, 2612, 440, 2, 26);
      rowCoins(coins, 2790, 466, 3, 35);
      rowCoins(coins, 3000, 381, 3, 35);
      arcCoins(coins, 3172, 520, 3, 42, 42);
      rowCoins(coins, 3410, 466, 3, 35);
      rowCoins(coins, 3600, 381, 3, 35);
      rowCoins(coins, 3780, 301, 2, 28);
      arcCoins(coins, 3912, 520, 3, 42, 42);
      rowCoins(coins, 4180, 456, 3, 35);
      rowCoins(coins, 4380, 366, 3, 35);
      rowCoins(coins, 5440, 558, 2, 42);

      const slimes = [
        makeSlime(1000, 980, 1240, 620, 'purple', 100),
        makeSlime(1680, 1660, 1850, 620, 'purple', 108),
        makeSlime(2260, 2250, 2520, 620, 'purple', 112),
        makeSlime(2990, 2980, 3130, 620, 'purple', 105),
        makeSlime(3500, 3500, 3800, 620, 'purple', 118),
        makeSlime(4290, 4270, 4440, 620, 'purple', 115)
      ];

      const hazards = [
        { x: 1600, y: GROUND_Y - 26, w: 72, h: 26, type: 'spikes' },
        { x: 2900, y: GROUND_Y - 26, w: 72, h: 26, type: 'spikes' },
        { x: 4180, y: GROUND_Y - 26, w: 72, h: 26, type: 'spikes' }
      ];
      const lava = [
        { x: 700, w: 130 }, { x: 1300, w: 150 }, { x: 1900, w: 170 },
        { x: 2560, w: 160 }, { x: 3160, w: 180 }, { x: 3900, w: 170 }
      ];
      lava.forEach((l) => hazards.push({ x: l.x, y: 672, w: l.w, h: 120, type: 'lava' }));

      l3 = {
        id: 'castle', name: 'Замок Короля слаймов', width: 5800, spawnX: 110,
        platforms, coins, slimes, hazards,
        hearts: [
          { x: 2580, y: 294, w: 26, h: 26, taken: false },
          { x: 3846, y: 296, w: 26, h: 26, taken: false }
        ],
        checkpoints: [cp(110), cp(870), cp(1850), cp(2110), cp(2745), cp(3360), cp(4095)],
        decor: [], lava,
        arena: { left: 4520, right: 5768 },
        boss: { x: 5340, y: GROUND_Y - 100, w: 112, h: 100, maxHp: 6, triggerX: 4680, minLeft: 4600, maxLeft: 5510, groundY: GROUND_Y },
        goal: makeGoal(5620, GROUND_Y, true)
      };
    }
    return [l1, l2, l3];
  }

  // ------------------------------------------------------------
  // HUD и оверлеи
  // ------------------------------------------------------------
  const HEART_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

  function updateHud(pulse) {
    if (!player) return;
    let html = '';
    for (let i = 0; i < player.maxHp; i++) {
      html += `<svg class="heart ${i < player.hp ? 'full' : ''}${pulse && i === player.hp - 1 ? ' pulse' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART_PATH}"/></svg>`;
    }
    heartsEl.innerHTML = html;
    const ratio = player.hp / player.maxHp;
    healthFill.style.width = (ratio * 100) + '%';
    healthFill.classList.toggle('low', ratio <= 0.34);
    coinsEl.textContent = totalCoins;
    hudCoinsEl.textContent = totalCoins;
    scoreEl.textContent = totalScore;
    if (level) {
      levelNumEl.textContent = levelIndex + 1;
      levelNameEl.textContent = level.name;
      playerLevelEl.textContent = levelIndex + 1;
    }
  }

  function updateBossBar() {
    if (!boss) return;
    const hp = Math.max(0, boss.hp);
    bossHpText.textContent = hp + ' / ' + boss.maxHp;
    bossFill.style.width = (hp / boss.maxHp * 100) + '%';
  }

  function updateRotateHint() {
    const show = isTouch && window.innerHeight > window.innerWidth && state === 'playing' && window.innerWidth < 720;
    rotateHint.classList.toggle('show', show);
    rotateHint.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  function setState(s) {
    state = s;
    document.body.dataset.state = s;
    updateRotateHint();
  }

  function toast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function showOverlay(html) {
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
    overlay.scrollTop = 0;
  }
  function hideOverlay() {
    overlay.classList.add('hidden');
    overlay.innerHTML = '';
  }

  function statBlock(label, value, cls = '') {
    return `<div class="result-stat ${cls}"><small>${label}</small><b>${value}</b></div>`;
  }

  function showStartOverlay() {
    showOverlay(`
      <div class="overlay-card start-card">
        <div class="start-grid">
          <div class="start-copy">
            <span class="eyebrow">Новая игра · 3 уровня · босс</span>
            <h1>Илья<br><span>и Король слаймов</span></h1>
            <p class="lead">Привет, Илья! Впереди <b>три уровня</b>, коварные слаймы и огромный <b>Король слаймов</b>. Собирай монеты, прыгай по платформам и добудь золотой кубок!</p>
            <div class="controls-hint">
              <span class="key">A</span><span class="key">D</span> или <span class="key">←</span><span class="key">→</span> — бег
              <span class="key-sep">·</span> <span class="key">Пробел</span> — прыжок
              <span class="key-sep">·</span> <span class="key">P</span> — пауза
            </div>
            <button class="btn primary big" type="button" data-action="start">▶ Играть</button>
            <p class="hint">На телефоне — экранные кнопки внизу. Лучше играть горизонтально.</p>
          </div>
          <div class="start-art">
            <div class="preview-wrap">
              <canvas id="preview-canvas" width="720" height="640" aria-label="Илья бежит к слайму"></canvas>
              <span class="preview-tag">Это я!</span>
            </div>
          </div>
        </div>
      </div>`);
  }

  function showPauseOverlay() {
    showOverlay(`
      <div class="overlay-card">
        <div class="overlay-icon blue">II</div>
        <span class="overlay-badge">Пауза</span>
        <h2>Передышка</h2>
        <p class="subtitle">Илья остановился перевести дух. Продолжим приключение?</p>
        <div class="btn-row">
          <button class="btn primary" type="button" data-action="resume">Продолжить</button>
          <button class="btn secondary" type="button" data-action="restart">Начать уровень заново</button>
          <button class="btn ghost" type="button" data-action="menu">В меню</button>
        </div>
        <p class="pause-tip">Клавиша P или Esc — продолжить</p>
      </div>`);
  }

  function showDeadOverlay() {
    showOverlay(`
      <div class="overlay-card">
        <div class="overlay-icon red">♥</div>
        <span class="overlay-badge">Не сдавайся!</span>
        <h2>Илья, ты почти у цели!</h2>
        <p class="subtitle">Слаймы попались хитрые. Попробуем ещё раз? Можно продолжить с последнего чекпоинта — монеты и очки останутся с тобой.</p>
        <div class="btn-row">
          <button class="btn primary big" type="button" data-action="continue">Продолжить с чекпоинта</button>
          <button class="btn secondary" type="button" data-action="restart">Начать уровень заново</button>
          <button class="btn ghost" type="button" data-action="menu">В меню</button>
        </div>
      </div>`);
  }

  function showLevelCompleteOverlay() {
    const last = levelIndex >= levelDefs.length - 1;
    showOverlay(`
      <div class="overlay-card">
        <div class="overlay-icon">★</div>
        <span class="overlay-badge">Уровень ${levelIndex + 1} из ${levelDefs.length} пройден</span>
        <h2>${escapeHtml(level.name)} — пройден!</h2>
        <p class="subtitle">${last ? 'Замок пал! Остался последний шаг — забери золотой кубок.' : 'Отличный бег, Илья! Впереди новый, ещё более интересный уровень.'}</p>
        <div class="result-stats">
          ${statBlock('Монеты', '+' + (totalCoins - levelStartCoins), 'gold')}
          ${statBlock('Время', formatTime(levelTime))}
          ${statBlock('Очки', '+' + (totalScore - levelStartScore), 'green')}
        </div>
        <div class="btn-row">
          <button class="btn primary big" type="button" data-action="next">${last ? 'К финалу →' : 'Следующий уровень →'}</button>
          <button class="btn ghost" type="button" data-action="restart">Пройти заново</button>
        </div>
      </div>`);
  }

  function showVictoryOverlay() {
    showOverlay(`
      <div class="overlay-card victory-card">
        <span class="overlay-badge">Победа!</span>
        <h2>Король слаймов побеждён!</h2>
        <div class="cup-wrap">
          <canvas id="cup-canvas" width="600" height="472" aria-label="Золотой кубок"></canvas>
        </div>
        <p class="subtitle">Илья, ты прошёл все три уровня и забрал <b>золотой кубок</b>! Ты — настоящий герой Roblox-обби.</p>
        <div class="result-stats">
          ${statBlock('Монеты', totalCoins, 'gold')}
          ${statBlock('Очки', totalScore, 'green')}
          ${statBlock('Время', formatTime(totalTime))}
        </div>
        <div class="btn-row">
          <button class="btn primary big" type="button" data-action="play-again">Играть снова</button>
          <button class="btn ghost" type="button" data-action="menu">В меню</button>
        </div>
      </div>`);
  }

  // ------------------------------------------------------------
  // Загрузка уровней и переходы между состояниями
  // ------------------------------------------------------------
  function resetKeys() {
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    jumpBuffer = 0;
    document.querySelectorAll('.touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
  }

  function resetRun() {
    totalScore = 0;
    totalCoins = 0;
    totalTime = 0;
  }

  function loadLevel(idx) {
    levelIndex = idx;
    const def = levelDefs[idx];
    level = JSON.parse(JSON.stringify(def));
    levelStartScore = totalScore;
    levelStartCoins = totalCoins;
    levelStartTotalTime = totalTime;
    levelTime = 0;
    levelBonus = 0;
    particles = [];
    jumpBuffer = 0;
    cam.shake = 0;

    level.coins.forEach((c) => { c.taken = false; c.phase = Math.random() * TAU; });
    level.hearts.forEach((h) => { h.taken = false; h.phase = Math.random() * TAU; });
    level.slimes.forEach((s) => { s.dead = false; s.deadT = 0; s.phase = Math.random() * TAU; s.dir = s.dir || 1; });
    level.platforms.forEach((p) => {
      if (p.type === 'moving') { p.x = p.baseX; p.y = p.baseY; p.dx = 0; p.dy = 0; }
      if (p.type === 'crumble') { p.crumbleT = null; p.broken = false; p.respawn = 0; }
      if (p.gate) p.active = false;
    });
    level.checkpoints.forEach((c, i) => { c.active = i === 0; });
    level.goal.open = !level.boss;

    if (level.boss) {
      const b = level.boss;
      b.startX = b.x;
      b.startY = b.groundY - b.h;
      b.y = b.startY;
      b.active = false;
      b.dead = false;
      b.deadT = 0;
      b.hp = b.maxHp;
      b.vx = 0;
      b.vy = 0;
      b.onGround = true;
      b.jumpTimer = 0.9;
      b.jumpWindup = 0;
      b.hurtT = 0;
      b.landT = 0;
      b.spawned2 = false;
      b.spawned4 = false;
      b.barHideT = 0;
      boss = b;
    } else {
      boss = null;
    }

    checkpoint = { x: level.spawnX, surfaceY: GROUND_Y };
    player = {
      x: level.spawnX - PLAYER_W / 2, y: GROUND_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H,
      vx: 0, vy: 0, onGround: false, facing: 1, hp: 3, maxHp: 3, invuln: 0,
      coyote: 0.12, runPhase: 0, standingOn: null, prevX: 0, prevY: 0,
      landSquash: 0, dustT: 0
    };

    bossBar.classList.add('hidden');
    cam.x = clamp(player.x - viewW * 0.35, 0, Math.max(0, level.width - viewW));
    levelNumEl.textContent = idx + 1;
    levelNameEl.textContent = level.name;
    playerLevelEl.textContent = idx + 1;
    timerEl.textContent = '00:00';
    updateHud();
    updateBossBar();
  }

  function enterPlaying(showIntro = true) {
    hideOverlay();
    setState('playing');
    resetKeys();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    Sound.startMusic();
    if (showIntro) toast(`Уровень ${levelIndex + 1}: ${level.name}`, 2600);
  }

  function startGame() {
    Sound.ensure();
    resetRun();
    loadLevel(0);
    enterPlaying(true);
  }

  function restartLevel() {
    totalScore = levelStartScore;
    totalCoins = levelStartCoins;
    totalTime = levelStartTotalTime;
    loadLevel(levelIndex);
    enterPlaying(false);
  }

  function resetBossForRetry() {
    if (!boss || boss.dead) return;
    boss.hp = boss.maxHp;
    boss.active = false;
    boss.vx = 0;
    boss.vy = 0;
    boss.onGround = true;
    boss.x = boss.startX;
    boss.y = boss.startY;
    boss.jumpTimer = 0.9;
    boss.jumpWindup = 0;
    boss.hurtT = 0;
    boss.landT = 0;
    boss.deadT = 0;
    boss.spawned2 = false;
    boss.spawned4 = false;
    boss.barHideT = 0;
    level.slimes = level.slimes.filter((s) => s.kind !== 'mini');
    const gate = level.platforms.find((p) => p.gate);
    if (gate) gate.active = false;
    bossBar.classList.add('hidden');
    updateBossBar();
  }

  function respawnAtCheckpoint() {
    player.x = checkpoint.x - PLAYER_W / 2;
    player.y = checkpoint.surfaceY - PLAYER_H - 2;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.standingOn = null;
    player.landSquash = 0;
    player.invuln = Math.max(player.invuln, 1.8);
    jumpBuffer = 0;
  }

  function continueFromCheckpoint() {
    if (!level || !player) { startGame(); return; }
    if (boss && !boss.dead) resetBossForRetry();
    player.hp = player.maxHp;
    respawnAtCheckpoint();
    player.invuln = 2.2;
    updateHud();
    enterPlaying(false);
    toast('Вперёд, Илья! У тебя получится!', 1800);
  }

  function nextLevel() {
    const next = levelIndex + 1;
    if (next >= levelDefs.length) { showVictoryOverlay(); setState('victory'); return; }
    loadLevel(next);
    enterPlaying(true);
  }

  function togglePause() {
    if (state === 'playing') {
      cancelJumpAndKeys();
      Sound.stopMusic();
      setState('paused');
      showPauseOverlay();
    } else if (state === 'paused') {
      resumeGame();
    }
  }

  function cancelJumpAndKeys() {
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    jumpBuffer = 0;
    document.querySelectorAll('.touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
  }

  function resumeGame() {
    if (state !== 'paused') return;
    hideOverlay();
    cancelJumpAndKeys();
    setState('playing');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    Sound.startMusic();
  }

  function goMenu() {
    Sound.stopMusic();
    resetKeys();
    level = null;
    player = null;
    boss = null;
    particles = [];
    cam.x = 0;
    cam.shake = 0;
    bossBar.classList.add('hidden');
    toastEl.classList.remove('show');
    setState('start');
    showStartOverlay();
  }

  function handleAction(action) {
    switch (action) {
      case 'start': case 'play-again': Sound.ui(); startGame(); break;
      case 'resume': Sound.ui(); resumeGame(); break;
      case 'restart': Sound.ui(); restartLevel(); break;
      case 'menu': Sound.ui(); goMenu(); break;
      case 'next': Sound.ui(); nextLevel(); break;
      case 'continue': Sound.ui(); continueFromCheckpoint(); break;
      default: break;
    }
  }

  // ------------------------------------------------------------
  // Палитры и отрисовка игровых объектов
  // ------------------------------------------------------------
  const heartPath = new Path2D(HEART_PATH);

  const BLOCK_STYLES = {
    grass:   { top: '#5fd44a', topHi: '#a4f78a', front: '#9a6a35', frontDark: '#6f4a22', stud: '#7ee45f', edge: '#2b5a1d' },
    ice:     { top: '#c9f2ff', topHi: '#ffffff', front: '#5d9fd8', frontDark: '#33689f', stud: '#e9fbff', edge: '#214c7a' },
    castle:  { top: '#a45df0', topHi: '#d4a8ff', front: '#3a2359', frontDark: '#25143d', stud: '#c084ff', edge: '#140823' },
    bossfloor: { top: '#6a3aa8', topHi: '#b07df5', front: '#241237', frontDark: '#150925', stud: '#8b55d4', edge: '#0c0417' },
    moving:  { top: '#ffd23f', topHi: '#fff3a8', front: '#d18412', frontDark: '#9f5f08', stud: '#ffe37a', edge: '#5a3500' },
    gate:    { top: '#ff7ee8', topHi: '#ffd1f7', front: '#8b2fd6', frontDark: '#451087', stud: '#ff9ff0', edge: '#35095a' },
    pillar:  { top: '#b46bff', topHi: '#e2bdff', front: '#40225f', frontDark: '#29143e', stud: '#c88cff', edge: '#140823' },
    crumble: { top: '#e7c37a', topHi: '#ffe6b0', front: '#9a6b3a', frontDark: '#75502a', stud: '#f3d28f', edge: '#4e3216' },
    cloud:   { top: '#ffffff', topHi: '#ffffff', front: '#cfe4ff', frontDark: '#a9c5ec', stud: '#f4f9ff', edge: '#6c8fc4' },
    stone:   { top: '#c9d2e3', topHi: '#eef3ff', front: '#6e7d9c', frontDark: '#4c5976', stud: '#dfe7f5', edge: '#2a3350' }
  };

  function drawBlockOn(g, x, y, w, h, type, t) {
    const st = BLOCK_STYLES[type] || BLOCK_STYLES.stone;
    const r = Math.min(7, h / 2, w / 2);
    const topH = h > 80 ? 18 : (h > 36 ? 13 : 10);
    g.save();
    rr(g, x, y, w, h, r);
    g.clip();

    // Передняя грань
    const fg = g.createLinearGradient(0, y, 0, y + h);
    fg.addColorStop(0, st.front);
    fg.addColorStop(1, st.frontDark);
    g.fillStyle = fg;
    g.fillRect(x, y, w, h);

    // Верхняя «пластиковая» полоса
    const tg = g.createLinearGradient(0, y, 0, y + topH);
    tg.addColorStop(0, st.topHi);
    tg.addColorStop(0.45, st.top);
    tg.addColorStop(1, st.top);
    g.fillStyle = tg;
    g.fillRect(x, y, w, topH);

    // Тень под верхней полосой и блик сверху
    g.fillStyle = 'rgba(0,0,0,.20)';
    g.fillRect(x, y + topH, w, 2.5);
    g.fillStyle = 'rgba(255,255,255,.40)';
    g.fillRect(x + 2, y + 1, Math.max(0, w - 4), 1.6);

    // Шипы-«студы» как в Roblox
    if (w >= 26 && topH >= 9) {
      const step = 26;
      const sy = y + topH * 0.6;
      const count = Math.max(1, Math.floor((w - 10) / step));
      const total = (count - 1) * step;
      const sx0 = x + (w - total) / 2;
      for (let i = 0; i < count; i++) {
        const sx = sx0 + i * step;
        g.beginPath();
        g.ellipse(sx, sy, 7.2, 3.4, 0, 0, TAU);
        g.fillStyle = st.stud;
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,.22)';
        g.lineWidth = 1;
        g.stroke();
        g.beginPath();
        g.ellipse(sx - 1.4, sy - 1.2, 3.6, 1.3, 0, 0, TAU);
        g.fillStyle = 'rgba(255,255,255,.5)';
        g.fill();
      }
    }

    // Кирпичная кладка на высоких блоках
    if (h > 70) {
      g.strokeStyle = 'rgba(0,0,0,.15)';
      g.lineWidth = 1.4;
      let rowIdx = 0;
      for (let yy = y + topH + 28; yy < y + h; yy += 28, rowIdx++) {
        g.beginPath();
        g.moveTo(x, yy);
        g.lineTo(x + w, yy);
        g.stroke();
        for (let xx = x + (rowIdx % 2 ? 0 : 24); xx < x + w; xx += 48) {
          g.beginPath();
          g.moveTo(xx, yy - 28);
          g.lineTo(xx, yy);
          g.stroke();
        }
      }
    }

    // Боковые тени
    const sg = g.createLinearGradient(x, 0, x + w, 0);
    sg.addColorStop(0, 'rgba(255,255,255,.10)');
    sg.addColorStop(0.08, 'rgba(255,255,255,0)');
    sg.addColorStop(0.92, 'rgba(0,0,0,0)');
    sg.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = sg;
    g.fillRect(x, y, w, h);
    g.restore();

    rr(g, x, y, w, h, r);
    g.strokeStyle = st.edge;
    g.lineWidth = 2;
    g.stroke();
  }

  function drawSpikes(g, h) {
    const n = Math.max(1, Math.round(h.w / 24));
    const sw = h.w / n;
    const baseY = h.y + h.h;
    for (let i = 0; i < n; i++) {
      const sx = h.x + i * sw;
      const grad = g.createLinearGradient(sx, baseY - h.h - 2, sx + sw, baseY);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#c7d4ee');
      grad.addColorStop(1, '#6f82a8');
      g.beginPath();
      g.moveTo(sx + 1.5, baseY);
      g.lineTo(sx + sw / 2, baseY - h.h - 3);
      g.lineTo(sx + sw - 1.5, baseY);
      g.closePath();
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = '#25314f';
      g.lineWidth = 2;
      g.stroke();
      g.beginPath();
      g.moveTo(sx + sw / 2 - 2, baseY - 5);
      g.lineTo(sx + sw / 2, baseY - h.h + 1);
      g.lineTo(sx + sw / 2 + 2, baseY - 5);
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 1.5;
      g.stroke();
    }
    rr(g, h.x, baseY - 5, h.w, 6, 2);
    g.fillStyle = '#3b4a6b';
    g.fill();
  }

  function drawLava(g, x, y, w, h, t) {
    g.save();
    const glow = g.createLinearGradient(0, y - 70, 0, y);
    glow.addColorStop(0, 'rgba(255,120,20,0)');
    glow.addColorStop(1, 'rgba(255,130,25,.40)');
    g.fillStyle = glow;
    g.fillRect(x, y - 70, w, 70);
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#ffd84a');
    grad.addColorStop(0.22, '#ff7a1a');
    grad.addColorStop(1, '#9c120f');
    g.beginPath();
    g.moveTo(x, y + 9);
    for (let i = 0; i <= w; i += 10) {
      g.lineTo(x + i, y + 9 + Math.sin(t * 3.2 + (x + i) * 0.045) * 4.5);
    }
    g.lineTo(x + w, y + h);
    g.lineTo(x, y + h);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.fillStyle = 'rgba(255,245,170,.75)';
    const bubbles = Math.max(1, Math.floor(w / 55));
    for (let i = 0; i < bubbles; i++) {
      const bx = x + 24 + ((i * 67) % Math.max(1, w - 48));
      const by = y + 28 + ((i * 31) % 55);
      const r = 2.4 + Math.sin(t * 4 + i) * 1.2;
      g.beginPath();
      g.ellipse(bx, by + Math.sin(t * 2 + i) * 3, r, r * 0.7, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function drawCoin(g, c, t) {
    const cy = c.y + Math.sin(t * 3 + c.phase) * 4;
    const sx = 0.35 + 0.65 * Math.abs(Math.cos(t * 4 + c.phase));
    g.save();
    g.translate(c.x, cy);
    const glow = g.createRadialGradient(0, 0, 2, 0, 0, 27);
    glow.addColorStop(0, 'rgba(255,226,100,.38)');
    glow.addColorStop(1, 'rgba(255,226,100,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, 27, 0, TAU);
    g.fill();
    g.scale(sx, 1);
    g.beginPath();
    g.arc(0, 0, 14, 0, TAU);
    const grad = g.createLinearGradient(-14, -14, 14, 14);
    grad.addColorStop(0, '#fff5ad');
    grad.addColorStop(0.45, '#ffd23f');
    grad.addColorStop(1, '#d88a08');
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#8f5a05';
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 9.2, 0, TAU);
    g.lineWidth = 1.8;
    g.strokeStyle = 'rgba(255,250,200,.8)';
    g.stroke();
    rr(g, -4.5, -4.5, 9, 9, 2.2);
    g.fillStyle = '#b97808';
    g.fill();
    rr(g, -3, -3, 4.6, 4.6, 1.2);
    g.fillStyle = 'rgba(255,245,170,.6)';
    g.fill();
    g.beginPath();
    g.arc(-5.5, -6, 1.8, 0, TAU);
    g.fillStyle = '#fffbe0';
    g.fill();
    g.restore();
  }

  function drawHeartPickup(g, h, t) {
    const y = h.y + Math.sin(t * 3 + (h.phase || 0)) * 5;
    g.save();
    g.translate(h.x, y);
    const glow = g.createRadialGradient(0, 0, 2, 0, 0, 30);
    glow.addColorStop(0, 'rgba(255,90,130,.42)');
    glow.addColorStop(1, 'rgba(255,90,130,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, 30, 0, TAU);
    g.fill();
    g.scale(1.55, 1.55);
    g.translate(-12, -12.4);
    g.fillStyle = '#ff4d6d';
    g.strokeStyle = '#7e1230';
    g.lineWidth = 1.8;
    g.fill(heartPath);
    g.stroke(heartPath);
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.ellipse(7, 7.5, 2.2, 1.5, -0.6, 0, TAU);
    g.fill();
    g.restore();
  }

  function drawCheckpoint(g, c, t) {
    g.save();
    g.translate(c.x, c.y);
    g.fillStyle = 'rgba(0,0,0,.22)';
    g.beginPath();
    g.ellipse(0, 2, 32, 8, 0, 0, TAU);
    g.fill();
    rr(g, -28, -10, 56, 12, 5);
    g.fillStyle = c.active ? '#36d36b' : '#7f95bf';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#16305a';
    g.stroke();
    g.fillStyle = '#d7e0f2';
    rr(g, -3, -96, 6, 88, 2.5);
    g.fill();
    g.strokeStyle = '#34446a';
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.arc(0, -98, 5.5, 0, TAU);
    g.fillStyle = c.active ? '#ffd23f' : '#9fb3d9';
    g.fill();
    g.strokeStyle = '#5b4206';
    g.lineWidth = 2;
    g.stroke();
    const wob = Math.sin(t * 5);
    g.beginPath();
    g.moveTo(3, -90);
    g.quadraticCurveTo(20, -86 + wob * 4, 35, -88 + wob * 5);
    g.lineTo(31, -62 + wob * 5 * 0.8);
    g.quadraticCurveTo(17, -60 + wob * 3, 3, -68);
    g.closePath();
    g.fillStyle = c.active ? '#3ee07a' : '#6d84b0';
    g.fill();
    g.strokeStyle = c.active ? '#157a3d' : '#3a4d75';
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.arc(17, -76, 4, 0, TAU);
    g.fill();
    g.restore();
  }

  function drawGoal(g, goal, t, open) {
    const cx = goal.x + 42;
    const baseY = goal.y;
    g.save();
    if (open) {
      const pulse = 0.85 + Math.sin(t * 4) * 0.15;
      const glow = g.createRadialGradient(cx, baseY - 55, 8, cx, baseY - 55, 105);
      glow.addColorStop(0, `rgba(110,230,255,${0.5 * pulse})`);
      glow.addColorStop(0.55, `rgba(150,90,255,${0.24 * pulse})`);
      glow.addColorStop(1, 'rgba(150,90,255,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, baseY - 55, 105, 0, TAU);
      g.fill();
    }
    // Основание
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.beginPath();
    g.ellipse(cx, baseY + 2, 52, 10, 0, 0, TAU);
    g.fill();
    rr(g, cx - 48, baseY - 12, 96, 14, 6);
    const bg = g.createLinearGradient(0, baseY - 12, 0, baseY + 2);
    bg.addColorStop(0, open ? '#7df3ff' : '#aab6cf');
    bg.addColorStop(1, open ? '#3d6bff' : '#58688f');
    g.fillStyle = bg;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#16224a';
    g.stroke();

    // Портал (дверь с закруглённым верхом)
    const w = 76, h = 104, r = w / 2;
    const left = cx - w / 2, top = baseY - 12 - h;
    const doorPath = () => {
      g.beginPath();
      g.moveTo(left, baseY - 12);
      g.lineTo(left, top + r);
      g.arc(cx, top + r, r, Math.PI, 0);
      g.lineTo(left + w, baseY - 12);
      g.closePath();
    };
    g.save();
    doorPath();
    g.clip();
    if (open) {
      const ig = g.createRadialGradient(cx, baseY - 58, 4, cx, baseY - 58, 64);
      ig.addColorStop(0, '#ffffff');
      ig.addColorStop(0.3, '#7df3ff');
      ig.addColorStop(0.7, '#6a55ff');
      ig.addColorStop(1, '#2b0f6b');
      g.fillStyle = ig;
      g.fillRect(left - 4, top - 4, w + 8, h + 10);
      // Закрученные лучи
      g.save();
      g.translate(cx, baseY - 56);
      g.rotate(t * 1.6);
      for (let i = 0; i < 5; i++) {
        g.rotate(TAU / 5);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(18, -22, 4, -54);
        g.strokeStyle = 'rgba(255,255,255,.45)';
        g.lineWidth = 3;
        g.stroke();
      }
      g.restore();
      for (let i = 0; i < 7; i++) {
        const a = t * 2 + i * 0.9;
        const rad = 14 + (i % 3) * 10;
        const sx = cx + Math.cos(a) * rad;
        const sy = baseY - 56 + Math.sin(a * 1.3) * (30 + (i % 2) * 10);
        g.fillStyle = 'rgba(255,255,255,.85)';
        g.beginPath();
        g.arc(sx, sy, 1.6 + (i % 2), 0, TAU);
        g.fill();
      }
    } else {
      const cg = g.createLinearGradient(0, top, 0, baseY);
      cg.addColorStop(0, '#3b3f63');
      cg.addColorStop(1, '#191a33');
      g.fillStyle = cg;
      g.fillRect(left - 4, top - 4, w + 8, h + 10);
      // Решётка
      g.strokeStyle = 'rgba(255,255,255,.14)';
      g.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo(left + (w / 4) * i, top);
        g.lineTo(left + (w / 4) * i, baseY);
        g.stroke();
      }
      // Замок
      g.strokeStyle = '#ffd23f';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(cx, baseY - 72, 9, Math.PI, 0);
      g.stroke();
      rr(g, cx - 13, baseY - 72, 26, 22, 5);
      g.fillStyle = '#ffd23f';
      g.fill();
      g.strokeStyle = '#6b4a05';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#6b4a05';
      g.beginPath();
      g.arc(cx, baseY - 62, 3.2, 0, TAU);
      g.fill();
      g.fillRect(cx - 1.5, baseY - 62, 3, 7);
    }
    g.restore();

    // Рамка портала
    doorPath();
    g.lineWidth = 8;
    g.strokeStyle = open ? '#ffd23f' : '#7c88a8';
    g.stroke();
    doorPath();
    g.lineWidth = 2.5;
    g.strokeStyle = open ? '#8a5a05' : '#2a3350';
    g.stroke();

    // Табличка
    rr(g, cx - 48, top - 32, 96, 25, 9);
    g.fillStyle = open ? '#14224a' : '#3a4160';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = open ? '#ffd23f' : '#7c88a8';
    g.stroke();
    g.fillStyle = open ? '#ffd23f' : '#b7c2dc';
    g.font = '900 ' + (open ? 14 : 11) + 'px ' + FONT_DISPLAY;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(open ? 'ФИНИШ' : 'ЗАКРЫТО', cx, top - 19);
    g.restore();
  }

  function drawParticles(g) {
    for (const p of particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'text') {
        g.save();
        g.globalAlpha = a;
        g.font = '900 21px ' + FONT_DISPLAY;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 5;
        g.strokeStyle = 'rgba(10,14,32,.75)';
        g.strokeText(p.text, p.x, p.y);
        g.fillStyle = p.color || '#ffffff';
        g.fillText(p.text, p.x, p.y);
        g.restore();
      } else {
        g.globalAlpha = a;
        g.fillStyle = p.color;
        if (p.square) {
          g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else {
          g.beginPath();
          g.arc(p.x, p.y, p.size * a + 0.6, 0, TAU);
          g.fill();
        }
      }
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------
  // Илья: фото-голова + блочное тело
  // ------------------------------------------------------------
  function drawHeadOn(g, cx, topY, size, t, tilt = 0) {
    const pad = 3.5;
    g.save();
    g.translate(cx, topY + size / 2);
    g.rotate(tilt);
    rr(g, -size / 2 - pad, -size / 2 - pad, size + pad * 2, size + pad * 2, 12);
    g.fillStyle = '#f4f0e8';
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = '#1a2644';
    g.stroke();
    g.save();
    rr(g, -size / 2, -size / 2, size, size, 9);
    g.clip();
    if (heroReady) {
      const side = Math.min(heroImg.width, heroImg.height);
      const sx = (heroImg.width - side) / 2, sy = (heroImg.height - side) / 2;
      g.drawImage(heroImg, sx, sy, side, side, -size / 2, -size / 2, size, size);
    } else {
      g.fillStyle = '#f0c29f';
      g.fillRect(-size / 2, -size / 2, size, size);
      g.fillStyle = '#5a3a22';
      g.fillRect(-size / 2, -size / 2, size, size * 0.3);
    }
    const sh = g.createLinearGradient(0, -size / 2, 0, size / 2);
    sh.addColorStop(0, 'rgba(255,255,255,.12)');
    sh.addColorStop(0.7, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = sh;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.restore();
    g.beginPath();
    g.moveTo(-size / 2 + 6, -size / 2 + 2);
    g.lineTo(-size / 2 + 19, -size / 2 + 2);
    g.strokeStyle = 'rgba(255,255,255,.6)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.stroke();
    g.restore();
  }

  // p: { vx, vy, onGround, facing, runPhase, invuln, landSquash, t }
  function drawHeroOn(g, cx, feetY, s, p) {
    const t = p.t || 0;
    const facing = p.facing || 1;
    g.save();
    if (p.invuln > 0 && Math.floor(t * 18) % 2 === 0) g.globalAlpha = 0.55;
    g.translate(cx, feetY);

    if (p.onGround) {
      g.save();
      g.globalAlpha *= 0.25;
      g.fillStyle = '#000000';
      g.beginPath();
      g.ellipse(0, 2 * s, 22 * s, 6 * s, 0, 0, TAU);
      g.fill();
      g.restore();
    }

    const squash = p.landSquash || 0;
    g.scale(s * (1 + squash * 0.14), s * (1 - squash * 0.16));

    const ground = p.onGround;
    const speed = Math.abs(p.vx || 0);
    const moving = ground && speed > 25;
    const ph = p.runPhase || 0;
    const swing = moving ? Math.sin(ph) * 0.82 : 0;
    const bob = moving ? -Math.abs(Math.sin(ph)) * 2.4 : (ground ? Math.sin(t * 2.6) * 1.0 : 0);
    const rising = (p.vy || 0) < -80;

    // ---- Тело (зеркалим по направлению движения) ----
    g.save();
    g.translate(0, bob);
    g.scale(facing, 1);
    if (moving) g.rotate(0.055);

    // Ноги: зелёные шорты, кожа, белые кроссовки
    const leg = (side, angle) => {
      g.save();
      g.translate(side * 8.6, -27);
      g.rotate(angle);
      rr(g, -8.2, -3, 16.4, 17, 4);
      g.fillStyle = '#3fae4b';
      g.fill();
      g.strokeStyle = '#1f6b30';
      g.lineWidth = 1.6;
      g.stroke();
      rr(g, -8.2, -3, 5, 17, 3);
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.fill();
      rr(g, -5.6, 13, 11.2, 9, 2.5);
      g.fillStyle = '#f0c29f';
      g.fill();
      g.strokeStyle = '#b98563';
      g.lineWidth = 1.4;
      g.stroke();
      rr(g, -8, 19, 18, 8.5, 3.5);
      g.fillStyle = '#ffffff';
      g.fill();
      g.strokeStyle = '#8e9ab5';
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = '#dfe6f3';
      g.fillRect(-8, 24.5, 18, 3);
      g.strokeStyle = '#b9c3d8';
      g.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        g.beginPath();
        g.moveTo(1 + i * 3, 20.5);
        g.lineTo(3 + i * 3, 23.2);
        g.stroke();
      }
      g.restore();
    };
    const legL = ground ? swing : (rising ? -0.55 : -0.3);
    const legR = ground ? -swing : (rising ? 0.35 : 0.3);
    leg(-1, legL);
    leg(1, legR);

    // Торс: серо-голубая футболка с мото-принтом
    rr(g, -17.5, -52, 35, 31, 6);
    const shirt = g.createLinearGradient(0, -52, 0, -21);
    shirt.addColorStop(0, '#a3b4d0');
    shirt.addColorStop(0.5, '#8498b8');
    shirt.addColorStop(1, '#667b9d');
    g.fillStyle = shirt;
    g.fill();
    g.strokeStyle = '#3f5172';
    g.lineWidth = 1.8;
    g.stroke();

    g.save();
    rr(g, -17.5, -52, 35, 31, 6);
    g.clip();
    // Диагональная гоночная полоса
    g.save();
    g.translate(0, -37);
    g.rotate(-0.2);
    g.fillStyle = 'rgba(28,42,74,.78)';
    g.fillRect(-26, -6.5, 52, 8.5);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillRect(-26, -10.5, 52, 2.5);
    g.fillStyle = 'rgba(255,210,63,.92)';
    g.fillRect(-26, 3, 52, 2.5);
    g.restore();
    // Эмблема на груди
    g.beginPath();
    g.arc(-7.5, -34, 6.4, 0, TAU);
    g.fillStyle = '#1d2b4c';
    g.fill();
    g.strokeStyle = '#e8eefb';
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = '#ffd23f';
    g.font = '900 8.5px ' + FONT_DISPLAY;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('M', -7.5, -33.3);
    // Клетчатый флажок
    g.fillStyle = 'rgba(255,255,255,.88)';
    g.fillRect(7, -45, 5, 5);
    g.fillRect(12, -40, 5, 5);
    g.fillStyle = 'rgba(29,43,76,.82)';
    g.fillRect(12, -45, 5, 5);
    g.fillRect(7, -40, 5, 5);
    // Ворот
    g.beginPath();
    g.arc(0, -52, 8, 0, Math.PI);
    g.strokeStyle = '#34476b';
    g.lineWidth = 2.4;
    g.stroke();
    g.restore();

    // Руки: рукав футболки + кисть
    const arm = (side, angle) => {
      g.save();
      g.translate(side * 17.5, -47);
      g.rotate(angle);
      rr(g, -5.8, -1, 11.6, 15, 4.5);
      g.fillStyle = '#889ab9';
      g.fill();
      g.strokeStyle = '#3f5172';
      g.lineWidth = 1.7;
      g.stroke();
      rr(g, -5, 12, 10, 14.5, 4.5);
      g.fillStyle = '#f0c29f';
      g.fill();
      g.strokeStyle = '#b98563';
      g.lineWidth = 1.6;
      g.stroke();
      g.beginPath();
      g.moveTo(-5.8, 12);
      g.lineTo(5.8, 12);
      g.strokeStyle = '#3f5172';
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
    };
    let armL, armR;
    if (moving) {
      armL = -swing * 0.9;
      armR = swing * 0.9;
    } else if (!ground) {
      armL = rising ? 2.05 : 1.45;
      armR = rising ? -2.05 : -1.45;
    } else {
      armL = Math.sin(t * 2.6) * 0.06;
      armR = -Math.sin(t * 2.6) * 0.06;
    }
    arm(-1, armL);
    arm(1, armR);
    g.restore();

    // ---- Голова с фотографией (не зеркалим) ----
    const headBob = bob * 0.9 + (moving ? Math.abs(Math.sin(ph * 2)) * 1.2 : 0);
    const tilt = moving ? Math.sin(ph) * 0.035 : Math.sin(t * 2.6) * 0.02;
    g.save();
    g.translate(0, headBob);
    drawHeadOn(g, 0, -97, 48, t, tilt);
    g.restore();

    g.restore();
  }

  // ------------------------------------------------------------
  // Слаймы
  // ------------------------------------------------------------
  const SLIME_COLORS = {
    green:  { hi: '#c9ff93', mid: '#58df62', dark: '#1d9a4b', edge: '#11552a' },
    ice:    { hi: '#e8fdff', mid: '#6cdaff', dark: '#2d7fdb', edge: '#143f7c' },
    purple: { hi: '#eccbff', mid: '#aa6bff', dark: '#5c2ac0', edge: '#2d106e' },
    mini:   { hi: '#ffd2f3', mid: '#ff69cb', dark: '#b2208a', edge: '#5d0b45' }
  };

  function drawSlime(g, s, t) {
    if (s.dead && s.deadT > 0.34) return;
    const col = SLIME_COLORS[s.kind] || SLIME_COLORS.green;
    const w = s.w, h = s.h, cx = s.x + w / 2, baseY = s.baseY;
    let k = 0, alpha = 1;
    if (s.dead) {
      k = clamp(s.deadT / 0.34, 0, 1);
      alpha = 1 - k;
    }
    const hop = s.dead ? 0 : Math.abs(Math.sin(t * (s.kind === 'mini' ? 7 : 4.2) + s.phase)) * (s.kind === 'mini' ? 7 : 3.5);
    const r = Math.min(17, h * 0.46);
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(0,0,0,.22)';
    g.beginPath();
    g.ellipse(cx, baseY + 1, w * 0.4 * (1 - hop * 0.012), 5.5, 0, 0, TAU);
    g.fill();
    g.translate(cx, baseY - hop);
    g.scale(1 + k * 0.45, 1 + k * 0.45);
    const sq = 1 + Math.sin(t * 4.2 + s.phase) * 0.035;
    g.scale(1 + (1 - sq) * 0.6, sq);

    // Тело
    rr(g, -w / 2, -h, w, h, r);
    const grad = g.createLinearGradient(0, -h, 0, 0);
    grad.addColorStop(0, col.hi);
    grad.addColorStop(0.38, col.mid);
    grad.addColorStop(1, col.dark);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = col.edge;
    g.lineWidth = 2.4;
    g.stroke();

    // Блик и «студ» сверху
    g.save();
    rr(g, -w / 2, -h, w, h, r);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.30)';
    g.beginPath();
    g.ellipse(-w * 0.12, -h * 0.86, w * 0.32, h * 0.085, -0.08, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(-w / 2, -h * 0.66, w, h * 0.07);
    g.restore();
    rr(g, -w * 0.15, -h - 3, w * 0.3, 8, 3);
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.fill();

    // Глаза
    const look = (s.dir || 1) * 2.2;
    const angry = s.kind === 'purple' || s.kind === 'mini';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * w * 0.21, -h * 0.6, w * 0.105, h * 0.13, 0, 0, TAU);
      g.fillStyle = '#ffffff';
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,.22)';
      g.lineWidth = 1.2;
      g.stroke();
      g.beginPath();
      g.arc(side * w * 0.21 + look, -h * 0.6, Math.min(w * 0.055, 2.9), 0, TAU);
      g.fillStyle = angry ? '#7a1a1a' : '#14203c';
      g.fill();
      g.beginPath();
      g.arc(side * w * 0.21 + look - 1, -h * 0.64, 1.1, 0, TAU);
      g.fillStyle = '#ffffff';
      g.fill();
      if (angry) {
        g.beginPath();
        g.moveTo(side * w * 0.21 - side * w * 0.095, -h * 0.73);
        g.lineTo(side * w * 0.21 + side * w * 0.085, -h * 0.67);
        g.strokeStyle = col.edge;
        g.lineWidth = 2.2;
        g.lineCap = 'round';
        g.stroke();
      }
    }

    // Рот и щёчки
    g.strokeStyle = col.edge;
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    if (angry) {
      g.beginPath();
      g.arc(0, -h * 0.37, w * 0.15, 0.1 * Math.PI, 0.9 * Math.PI);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath();
      g.moveTo(-w * 0.075, -h * 0.385);
      g.lineTo(-w * 0.04, -h * 0.31);
      g.lineTo(-w * 0.005, -h * 0.385);
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.arc(0, -h * 0.44, w * 0.15, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,120,150,.35)';
    g.beginPath();
    g.ellipse(-w * 0.33, -h * 0.44, 3.8, 2.4, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(w * 0.33, -h * 0.44, 3.8, 2.4, 0, 0, TAU);
    g.fill();

    g.restore();
  }

  // ------------------------------------------------------------
  // Король слаймов
  // ------------------------------------------------------------
  function drawBoss(g, b, t) {
    if (!b || b.dead) return;
    const cx = b.x + b.w / 2, bw = b.w, bh = b.h, bottom = b.y + b.h, ground = b.groundY;
    const air = Math.max(0, ground - bottom);
    const shScale = clamp(1 - air / 520, 0.35, 1);
    g.save();
    if (b.hurtT > 0 && Math.floor(b.hurtT * 28) % 2 === 0) g.globalAlpha = 0.62;

    // Тень на полу
    g.fillStyle = 'rgba(0,0,0,.26)';
    g.beginPath();
    g.ellipse(cx, ground + 2, bw * 0.41 * shScale, 8 * shScale, 0, 0, TAU);
    g.fill();

    // Прицел на месте падения
    if (b.active && !b.onGround) {
      g.save();
      g.strokeStyle = 'rgba(255,80,120,.6)';
      g.lineWidth = 3;
      g.setLineDash([10, 8]);
      g.beginPath();
      g.ellipse(cx, ground - 2, 40, 10, 0, 0, TAU);
      g.stroke();
      g.restore();
    }

    g.translate(cx, bottom);
    let sx = 1, sy = 1;
    if (b.landT > 0) { sx = 1 + b.landT * 0.14; sy = 1 - b.landT * 0.15; }
    if (b.jumpWindup > 0) { const k = 1 - b.jumpWindup / 0.42; sx = 1 - 0.14 * k; sy = 1 + 0.15 * k; }
    if (!b.onGround) { sx = 0.95; sy = 1.06; }
    if (b.onGround && b.jumpWindup <= 0 && b.landT <= 0) {
      const br = Math.sin(t * 2.6) * 0.018;
      sx = 1 + br; sy = 1 - br;
    }
    g.scale(sx, sy);

    const hit = b.hurtT > 0;
    const col = hit
      ? { hi: '#fff3c4', mid: '#ffb43e', dark: '#c2440f', edge: '#5a1604' }
      : { hi: '#ffc8f3', mid: '#cf5eff', dark: '#6a22c4', edge: '#300a62' };

    // Тело
    rr(g, -bw / 2, -bh, bw, bh, 27);
    const grad = g.createLinearGradient(0, -bh, 0, 0);
    grad.addColorStop(0, col.hi);
    grad.addColorStop(0.36, col.mid);
    grad.addColorStop(1, col.dark);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = col.edge;
    g.lineWidth = 3.4;
    g.stroke();

    // Глянец и животик
    g.save();
    rr(g, -bw / 2, -bh, bw, bh, 27);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.beginPath();
    g.ellipse(-14, -bh + 15, 30, 8, -0.08, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.10)';
    g.beginPath();
    g.ellipse(0, -16, 36, 19, 0, 0, TAU);
    g.fill();
    g.restore();
    rr(g, -17, -bh - 4, 34, 9, 4);
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fill();

    // Лицо
    if (!b.active) {
      // Спит до начала боя
      g.strokeStyle = '#3a0d5c';
      g.lineWidth = 3.6;
      g.lineCap = 'round';
      for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(side * 20, -64, 9, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
      g.beginPath();
      g.arc(0, -40, 9, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.font = '900 17px ' + FONT_DISPLAY;
      g.textAlign = 'center';
      const zz = (t * 0.5) % 1;
      g.globalAlpha *= 1 - zz;
      g.fillText('Z', bw / 2 + 12 + zz * 16, -bh - 10 - zz * 26);
      g.globalAlpha = 1;
    } else {
      // Глаза
      const look = clamp((player.x + player.w / 2 - cx) / 180, -1, 1) * 3;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.ellipse(side * 21, -64, 15, 17, 0, 0, TAU);
        g.fillStyle = '#ffffff';
        g.fill();
        g.strokeStyle = 'rgba(40,10,70,.5)';
        g.lineWidth = 2;
        g.stroke();
        g.beginPath();
        g.arc(side * 21 + look, -62, 7.2, 0, TAU);
        g.fillStyle = '#ff3b5c';
        g.fill();
        g.beginPath();
        g.arc(side * 21 + look, -62, 3.4, 0, TAU);
        g.fillStyle = '#2a0b1c';
        g.fill();
        g.beginPath();
        g.arc(side * 21 + look - 2.2, -65, 2.2, 0, TAU);
        g.fillStyle = '#ffffff';
        g.fill();
        // Сердитые брови
        g.beginPath();
        g.moveTo(side * 36, -88);
        g.lineTo(side * 9, -76);
        g.strokeStyle = '#3a0d5c';
        g.lineWidth = 5.5;
        g.lineCap = 'round';
        g.stroke();
      }
      // Пасть с зубами
      g.beginPath();
      g.moveTo(-23, -40);
      g.quadraticCurveTo(0, -20, 23, -40);
      g.closePath();
      g.fillStyle = '#3a0d5c';
      g.fill();
      g.fillStyle = '#fff6e8';
      g.beginPath();
      g.moveTo(-12, -35); g.lineTo(-6, -27); g.lineTo(0, -33); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(12, -35); g.lineTo(6, -27); g.lineTo(0, -33); g.closePath(); g.fill();
      // Щёчки
      g.fillStyle = 'rgba(255,130,170,.35)';
      g.beginPath(); g.ellipse(-39, -44, 7, 4.5, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(39, -44, 7, 4.5, 0, 0, TAU); g.fill();
    }

    // Корона
    g.save();
    g.translate(0, -bh + 7);
    g.rotate(Math.sin(t * 3) * 0.05);
    g.beginPath();
    g.moveTo(-27, 0);
    g.lineTo(-31, -28);
    g.lineTo(-16, -14);
    g.lineTo(0, -36);
    g.lineTo(16, -14);
    g.lineTo(31, -28);
    g.lineTo(27, 0);
    g.closePath();
    const cg = g.createLinearGradient(0, -36, 0, 0);
    cg.addColorStop(0, '#fff3a0');
    cg.addColorStop(0.5, '#ffd23f');
    cg.addColorStop(1, '#e39a0c');
    g.fillStyle = cg;
    g.fill();
    g.strokeStyle = '#674106';
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.stroke();
    rr(g, -29, -8, 58, 10, 3.5);
    g.fillStyle = '#ffbf1f';
    g.fill();
    g.strokeStyle = '#674106';
    g.lineWidth = 2.5;
    g.stroke();
    const gems = [[-16, -40, '#5be7ff'], [0, -52, '#ff4d6d'], [16, -40, '#5be7ff']];
    for (const [gx, gy, gc] of gems) {
      g.beginPath();
      g.arc(gx, gy, 3.4, 0, TAU);
      g.fillStyle = gc;
      g.fill();
      g.strokeStyle = '#674106';
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.restore();

    // Восклицательный знак перед прыжком
    if (b.jumpWindup > 0) {
      g.fillStyle = '#fff3a0';
      g.strokeStyle = '#674106';
      g.lineWidth = 4;
      g.font = '900 40px ' + FONT_DISPLAY;
      g.textAlign = 'center';
      g.strokeText('!', 0, -bh - 44);
      g.fillText('!', 0, -bh - 44);
    }
    g.restore();
  }

  // ------------------------------------------------------------
  // Фоны уровней (экранные координаты)
  // ------------------------------------------------------------
  function ridge(g, baseY, amp, wl, color, offset, W, H, sharp) {
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) {
      const u = (x + offset) / wl;
      const k = sharp
        ? 0.35 + 0.65 * Math.abs(Math.sin(u)) + 0.18 * Math.abs(Math.sin(u * 2.7 + 0.8))
        : 0.55 + 0.3 * Math.sin(u) + 0.15 * Math.sin(u * 2.3 + 1.3);
      g.lineTo(x, baseY - amp * k);
    }
    g.lineTo(W, H);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  function drawCloudShape(g, x, y, sz, alpha) {
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = '#ffffff';
    rr(g, x, y, sz * 2.3, sz * 0.72, sz * 0.36);
    g.fill();
    rr(g, x + sz * 0.3, y - sz * 0.38, sz * 0.95, sz * 0.78, sz * 0.34);
    g.fill();
    rr(g, x + sz * 1.05, y - sz * 0.52, sz * 0.82, sz * 0.9, sz * 0.32);
    g.fill();
    g.restore();
  }

  function drawCastleSil(g, x, baseY, hh, color, t) {
    g.fillStyle = color;
    g.fillRect(x - 70, baseY - hh * 0.5, 230, hh * 0.5 + 2);
    const towers = [[-82, 0.95, 46], [-12, 1.18, 38], [54, 0.82, 42], [122, 1.02, 40]];
    for (const [ox, hk, tw] of towers) {
      const th = hh * hk;
      g.fillStyle = color;
      g.fillRect(x + ox, baseY - th, tw, th + 2);
      g.beginPath();
      g.moveTo(x + ox - 9, baseY - th + 2);
      g.lineTo(x + ox + tw / 2, baseY - th - 40);
      g.lineTo(x + ox + tw + 9, baseY - th + 2);
      g.closePath();
      g.fill();
      for (let wy = 0; wy < 3; wy++) {
        const glow = 0.55 + 0.35 * Math.sin(t * 2.2 + ox * 0.3 + wy * 1.4);
        g.fillStyle = `rgba(255,190,80,${glow.toFixed(2)})`;
        g.fillRect(x + ox + tw / 2 - 4, baseY - th + 20 + wy * 30, 8, 13);
        g.beginPath();
        g.arc(x + ox + tw / 2, baseY - th + 20 + wy * 30, 4, Math.PI, 0);
        g.fill();
      }
    }
  }

  function drawBackground(themeIdx, camX, t) {
    const g = ctx, W = cssW, H = cssH, s = scale;
    const par = camX * s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;

    const sky = g.createLinearGradient(0, 0, 0, H);
    if (themeIdx === 1) {
      sky.addColorStop(0, '#0b1949');
      sky.addColorStop(0.52, '#3e72c4');
      sky.addColorStop(1, '#c2e7ff');
    } else if (themeIdx === 2) {
      sky.addColorStop(0, '#1b0637');
      sky.addColorStop(0.46, '#741d6b');
      sky.addColorStop(0.8, '#f26d3d');
      sky.addColorStop(1, '#ffb347');
    } else {
      sky.addColorStop(0, '#3ea9ff');
      sky.addColorStop(0.55, '#8fdcff');
      sky.addColorStop(1, '#e6f9ff');
    }
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    if (themeIdx === 0) {
      // Солнце
      const sx = W * 0.8 - par * 0.02, sy = H * 0.18, sr = H * 0.078;
      const glow = g.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 3.4);
      glow.addColorStop(0, 'rgba(255,240,150,.75)');
      glow.addColorStop(0.5, 'rgba(255,240,150,.22)');
      glow.addColorStop(1, 'rgba(255,240,150,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(sx, sy, sr * 3.4, 0, TAU);
      g.fill();
      g.fillStyle = '#ffe45c';
      g.beginPath();
      g.arc(sx, sy, sr, 0, TAU);
      g.fill();
      g.fillStyle = '#fff4a8';
      g.beginPath();
      g.arc(sx - sr * 0.25, sy - sr * 0.25, sr * 0.6, 0, TAU);
      g.fill();
      // Облака
      for (let i = 0; i < 6; i++) {
        const span = W + 360;
        const x = ((i * W * 0.27 + t * (8 + (i % 3) * 4) - par * (0.04 + (i % 3) * 0.025)) % span + span) % span - 180;
        const y = H * (0.08 + ((i * 0.071) % 0.3));
        drawCloudShape(g, x, y, H * (0.04 + (i % 3) * 0.012), 0.82);
      }
      // Холмы
      ridge(g, H * 0.76, H * 0.13, H * 0.46, '#8fe08a', par * 0.1 + 40, W, H, false);
      ridge(g, H * 0.84, H * 0.12, H * 0.34, '#5cbf64', par * 0.22 + 130, W, H, false);
      ridge(g, H * 0.9, H * 0.09, H * 0.25, '#43a552', par * 0.38 + 260, W, H, false);
    } else if (themeIdx === 1) {
      // Звёзды
      for (let i = 0; i < 46; i++) {
        const sx = ((i * 0.6180339) % 1) * W;
        const sy = ((i * 0.381966) % 1) * H * 0.55;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + i * 2.1));
        g.fillStyle = `rgba(255,255,255,${(tw * 0.85).toFixed(2)})`;
        g.fillRect(sx, sy, 2.2, 2.2);
      }
      // Луна
      const mx = W * 0.8 - par * 0.02, my = H * 0.2, mr = H * 0.082;
      const halo = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.6);
      halo.addColorStop(0, 'rgba(210,235,255,.55)');
      halo.addColorStop(0.5, 'rgba(170,210,255,.16)');
      halo.addColorStop(1, 'rgba(170,210,255,0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(mx, my, mr * 3.6, 0, TAU);
      g.fill();
      g.fillStyle = '#f1f8ff';
      g.beginPath();
      g.arc(mx, my, mr, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(165,195,235,.4)';
      g.beginPath(); g.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx + mr * 0.3, my + mr * 0.25, mr * 0.17, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx + mr * 0.05, my - mr * 0.45, mr * 0.11, 0, TAU); g.fill();
      // Морозные облака
      for (let i = 0; i < 5; i++) {
        const span = W + 360;
        const x = ((i * W * 0.29 + t * (10 + (i % 2) * 6) - par * (0.05 + (i % 3) * 0.03)) % span + span) % span - 180;
        const y = H * (0.1 + ((i * 0.083) % 0.32));
        drawCloudShape(g, x, y, H * (0.045 + (i % 3) * 0.012), 0.34);
      }
      // Ледяные горы
      ridge(g, H * 0.77, H * 0.26, H * 0.42, '#7fa6d8', par * 0.1 + 70, W, H, true);
      ridge(g, H * 0.84, H * 0.22, H * 0.31, '#5578b0', par * 0.22 + 240, W, H, true);
      ridge(g, H * 0.91, H * 0.14, H * 0.22, '#3c5c92', par * 0.36 + 480, W, H, true);
    } else {
      // Огненные искры в небе
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 0.6180339) % 1) * W;
        const sy = ((i * 0.381966) % 1) * H * 0.5;
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.2 + i * 1.7));
        g.fillStyle = `rgba(255,220,150,${(tw * 0.7).toFixed(2)})`;
        g.beginPath();
        g.arc(sx, sy, 1.6 + (i % 3) * 0.5, 0, TAU);
        g.fill();
      }
      // Огромная луна
      const mx = W * 0.8 - par * 0.02, my = H * 0.29, mr = H * 0.115;
      const halo = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.2);
      halo.addColorStop(0, 'rgba(255,210,110,.6)');
      halo.addColorStop(0.5, 'rgba(255,150,70,.2)');
      halo.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(mx, my, mr * 3.2, 0, TAU);
      g.fill();
      const mg = g.createLinearGradient(0, my - mr, 0, my + mr);
      mg.addColorStop(0, '#fff0a8');
      mg.addColorStop(0.55, '#ffc65c');
      mg.addColorStop(1, '#ff9142');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, mr, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(190,90,40,.22)';
      g.beginPath(); g.arc(mx - mr * 0.3, my - mr * 0.25, mr * 0.24, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx + mr * 0.28, my + mr * 0.2, mr * 0.18, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx + mr * 0.05, my + mr * 0.45, mr * 0.12, 0, TAU); g.fill();
      // Горы
      ridge(g, H * 0.8, H * 0.22, H * 0.4, '#3a1350', par * 0.08 + 80, W, H, true);
      // Силуэты замков
      const span = W + 520;
      for (let i = 0; i < 3; i++) {
        const raw = i * (W + 220) * 0.52 + Math.sin(i * 2.3) * 40 - par * 0.17;
        const x = ((raw % span) + span) % span - 260;
        drawCastleSil(g, x, H * 0.865, H * 0.34, '#1d0a32', t);
      }
      ridge(g, H * 0.9, H * 0.1, H * 0.26, '#240b3a', par * 0.3 + 300, W, H, true);
    }
  }

  function drawWeather(themeIdx, t) {
    const g = ctx, W = cssW, H = cssH;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (themeIdx === 1) {
      // Снег
      const par = cam.x * scale;
      for (let i = 0; i < 80; i++) {
        const span = W + 40;
        const sp = 26 + (i % 5) * 9;
        const x = ((i * 97.13 + Math.sin(t * 1.1 + i) * 26 + t * 9 - par * (0.15 + (i % 3) * 0.12) * (sp / 40)) % span + span) % span - 20;
        const y = ((i * 53.7 + t * sp) % (H + 30)) - 15;
        const r = 1.4 + (i % 3) * 1.0;
        g.fillStyle = `rgba(255,255,255,${(0.45 + 0.35 * Math.sin(t * 2 + i)).toFixed(2)})`;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    } else if (themeIdx === 2) {
      // Угольки
      const par = cam.x * scale;
      for (let i = 0; i < 38; i++) {
        const span = W + 40;
        const sp = 28 + (i % 5) * 15;
        const x = ((i * 131.7 + Math.sin(t * 0.7 + i) * 44 - par * 0.2 * (sp / 40)) % span + span) % span - 20;
        const y = H - ((i * 67.3 + t * sp) % (H + 70)) + 20;
        const a = 0.35 + 0.45 * Math.abs(Math.sin(t * 2.5 + i));
        g.fillStyle = `rgba(255,${150 + (i % 4) * 20},60,${a.toFixed(2)})`;
        g.beginPath();
        g.arc(x, y, 1.6 + (i % 3) * 0.9, 0, TAU);
        g.fill();
      }
    } else {
      // Солнечные искорки
      const par = cam.x * scale;
      for (let i = 0; i < 20; i++) {
        const span = W + 40;
        const x = ((i * 173.3 + t * 12 - par * 0.2) % span + span) % span - 20;
        const y = H * 0.25 + ((i * 0.137) % 0.55) * H + Math.sin(t * 1.4 + i) * 16;
        const a = 0.25 + 0.4 * Math.abs(Math.sin(t * 1.8 + i * 1.3));
        g.fillStyle = `rgba(255,255,220,${a.toFixed(2)})`;
        g.beginPath();
        g.arc(x, y, 2.2, 0, TAU);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------
  // Анимации на оверлеях: превью Ильи и золотой кубок
  // ------------------------------------------------------------
  function starPath(g, cx, cy, outer, inner, points = 5) {
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? inner : outer;
      const a = -Math.PI / 2 + i * Math.PI / points;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  function drawPreview(now) {
    const pc = document.getElementById('preview-canvas');
    if (!pc) return;
    const g = pc.getContext('2d');
    if (!g) return;
    const t = now;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pc.width, pc.height);
    g.setTransform(2, 0, 0, 2, 0, 0);

    // Облака
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = '#ffffff';
    rr(g, 22, 38, 90, 26, 13); g.fill();
    rr(g, 50, 24, 48, 30, 14); g.fill();
    rr(g, 250, 60, 84, 24, 12); g.fill();
    rr(g, 282, 46, 42, 28, 13); g.fill();
    g.restore();

    drawCoin(g, { x: 66, y: 178, phase: t * 1.6 }, t);
    drawHeartPickup(g, { x: 318, y: 152, w: 26, h: 26, phase: t * 0.8 }, t);

    // Земля
    drawBlockOn(g, -20, 284, 400, 52, 'grass', t);

    // Слайм
    drawSlime(g, { x: 286, y: 246, w: 48, h: 40, baseY: 286, kind: 'green', speed: 0, dir: -1, dead: false, phase: t * 2.2, deadT: 0 }, t);

    // Илья бежит на месте
    const runPhase = t * 10.5;
    drawHeroOn(g, 148, 285, 2.22, { vx: 260, vy: 0, onGround: true, facing: 1, runPhase, invuln: 0, landSquash: 0, t });

    // Пыль из-под кроссовок
    g.save();
    g.globalAlpha = 0.35;
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      const k = (t * 2.2 + i * 0.37) % 1;
      g.beginPath();
      g.arc(106 - k * 36, 281 - k * 8, 4 + k * 5, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function drawCup(now) {
    const cc = document.getElementById('cup-canvas');
    if (!cc) return;
    const g = cc.getContext('2d');
    if (!g) return;
    const t = now;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cc.width, cc.height);
    g.setTransform(2, 0, 0, 2, 0, 0);

    // Сияние
    const halo = g.createRadialGradient(150, 100, 10, 150, 100, 128);
    halo.addColorStop(0, 'rgba(255,225,100,.6)');
    halo.addColorStop(0.55, 'rgba(255,190,60,.18)');
    halo.addColorStop(1, 'rgba(255,190,60,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 300, 236);

    // Лучи
    g.save();
    g.translate(150, 100);
    g.rotate(t * 0.3);
    for (let i = 0; i < 14; i++) {
      g.rotate(TAU / 14);
      g.beginPath();
      g.moveTo(46, -5);
      g.lineTo(140, -12);
      g.lineTo(140, 12);
      g.lineTo(46, 5);
      g.closePath();
      const a = 0.07 + 0.05 * Math.sin(t * 3 + i);
      g.fillStyle = `rgba(255,230,130,${Math.max(0, a).toFixed(3)})`;
      g.fill();
    }
    g.restore();

    // Конфетти
    const cols = ['#ff4d6d', '#3d7bff', '#36d36b', '#ffd23f', '#b06bff', '#2fe6ff'];
    for (let i = 0; i < 30; i++) {
      const x = ((i * 53.7 + Math.sin(t * 1.2 + i) * 18 + t * (8 + (i % 4) * 5)) % 310 + 310) % 310 - 5;
      const y = ((i * 41.3 + t * (24 + (i % 5) * 11)) % 250) - 8;
      g.save();
      g.translate(x, y);
      g.rotate(t * (1.5 + (i % 3)) + i);
      g.globalAlpha = 0.85;
      g.fillStyle = cols[i % cols.length];
      g.fillRect(-3, -2, 6 + (i % 3), 4);
      g.restore();
    }

    // Постамент
    g.strokeStyle = '#2a1508';
    g.lineWidth = 3;
    g.fillStyle = '#6b3f1c';
    rr(g, 100, 196, 100, 18, 6); g.fill(); g.stroke();
    rr(g, 112, 188, 76, 10, 4); g.fillStyle = '#8a5526'; g.fill(); g.stroke();
    rr(g, 120, 201, 60, 11, 3); g.fillStyle = '#ffd23f'; g.fill();
    g.strokeStyle = '#7a4e06'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#5b3605';
    g.font = '900 9px ' + FONT_DISPLAY;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ИЛЬЯ', 150, 207);

    // Ножка
    g.beginPath();
    g.moveTo(140, 148); g.lineTo(160, 148); g.lineTo(156, 188); g.lineTo(144, 188);
    g.closePath();
    const stemG = g.createLinearGradient(140, 0, 160, 0);
    stemG.addColorStop(0, '#a86905');
    stemG.addColorStop(0.4, '#ffe36d');
    stemG.addColorStop(1, '#b87408');
    g.fillStyle = stemG;
    g.fill();
    g.strokeStyle = '#674106';
    g.lineWidth = 3;
    g.stroke();
    g.beginPath(); g.ellipse(150, 160, 12, 6, 0, 0, TAU); g.fillStyle = '#ffd23f'; g.fill(); g.stroke();
    g.beginPath(); g.ellipse(150, 180, 11, 5, 0, 0, TAU); g.fillStyle = '#f0b322'; g.fill(); g.stroke();

    // Ручки
    const handle = (mirror) => {
      g.save();
      g.translate(150, 0);
      g.scale(mirror, 1);
      g.beginPath();
      g.moveTo(-50, 72);
      g.bezierCurveTo(-98, 66, -96, 132, -40, 132);
      g.lineCap = 'round';
      g.strokeStyle = '#674106';
      g.lineWidth = 15;
      g.stroke();
      g.strokeStyle = '#ffd23f';
      g.lineWidth = 9;
      g.stroke();
      g.restore();
    };
    handle(-1);
    handle(1);

    // Чаша
    const bowl = () => {
      g.beginPath();
      g.moveTo(92, 62);
      g.lineTo(208, 62);
      g.lineTo(200, 104);
      g.quadraticCurveTo(197, 138, 168, 149);
      g.lineTo(132, 149);
      g.quadraticCurveTo(103, 138, 100, 104);
      g.closePath();
    };
    bowl();
    const bg = g.createLinearGradient(92, 0, 208, 0);
    bg.addColorStop(0, '#a86905');
    bg.addColorStop(0.18, '#ffd23f');
    bg.addColorStop(0.36, '#fff6bd');
    bg.addColorStop(0.52, '#ffd23f');
    bg.addColorStop(0.8, '#e9a112');
    bg.addColorStop(1, '#9c5f04');
    g.fillStyle = bg;
    g.fill();
    g.strokeStyle = '#674106';
    g.lineWidth = 3.5;
    g.lineJoin = 'round';
    g.stroke();

    // Бегущий блик
    g.save();
    bowl();
    g.clip();
    const px = 70 + ((t * 70) % 190);
    g.translate(px, 100);
    g.rotate(-0.28);
    g.fillStyle = 'rgba(255,255,255,.42)';
    g.fillRect(-9, -90, 18, 180);
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.fillRect(14, -90, 7, 180);
    g.restore();

    // Ободок
    rr(g, 84, 52, 132, 15, 7.5);
    const rimG = g.createLinearGradient(0, 52, 0, 67);
    rimG.addColorStop(0, '#fff8c9');
    rimG.addColorStop(0.5, '#ffd23f');
    rimG.addColorStop(1, '#c9840a');
    g.fillStyle = rimG;
    g.fill();
    g.strokeStyle = '#674106';
    g.lineWidth = 3.2;
    g.stroke();

    // Звезда на чаше
    g.save();
    g.translate(150, 102);
    starPath(g, 0, 0, 18, 7.8, 5);
    g.fillStyle = '#fff8cc';
    g.fill();
    g.strokeStyle = '#a86905';
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();

    // Искры вокруг кубка
    for (let i = 0; i < 7; i++) {
      const a = t * 1.3 + i * 0.9;
      const rad = 72 + ((i * 37) % 48);
      const sx = 150 + Math.cos(a) * rad;
      const sy = 98 + Math.sin(a * 1.2) * rad * 0.75;
      const sz = 3 + 2 * Math.abs(Math.sin(t * 4 + i));
      g.save();
      g.translate(sx, sy);
      g.rotate(t + i);
      g.fillStyle = 'rgba(255,250,200,.9)';
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const r2 = k % 2 ? sz * 0.35 : sz;
        const ang = k * Math.PI / 4;
        const x = Math.cos(ang) * r2, y = Math.sin(ang) * r2;
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------
  // Игровая логика
  // ------------------------------------------------------------
  function isSolid(p) {
    if (p.noCollide) return false;
    if (p.gate && !p.active) return false;
    if (p.type === 'crumble' && p.broken) return false;
    return true;
  }

  function damagePlayer(amount, fromX) {
    if (state !== 'playing' || !player || player.invuln > 0) return;
    player.hp = Math.max(0, player.hp - amount);
    player.invuln = 1.5;
    cam.shake = Math.max(cam.shake, 10);
    Sound.hurt();
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#ff4d6d', 12, { speed: 260, up: 120 });
    spawnText(player.x + player.w / 2, player.y - 6, '-1 ♥', '#ff9db0');
    updateHud(true);
    if (player.hp <= 0) {
      die();
      return;
    }
    if (fromX !== null && fromX !== undefined) {
      player.vx = (player.x + player.w / 2 < fromX ? -1 : 1) * 430;
      player.vy = -540;
      player.onGround = false;
      player.standingOn = null;
    }
  }

  function die() {
    cancelJumpAndKeys();
    Sound.stopMusic();
    Sound.death();
    setState('dead');
    showDeadOverlay();
  }

  function updatePlayer(dt) {
    const pl = player;
    pl.invuln = Math.max(0, pl.invuln - dt);
    pl.landSquash = Math.max(0, pl.landSquash - dt * 4.5);

    // Горизонтальный ввод
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const onIce = pl.onGround && pl.standingOn && pl.standingOn.type === 'ice';
    const accel = pl.onGround ? (onIce ? 1250 : 3300) : 2400;
    const decel = pl.onGround ? (onIce ? 480 : 3500) : 850;
    if (dir !== 0) {
      pl.vx = approach(pl.vx, dir * MOVE_SPEED * (onIce ? 1.08 : 1), accel * dt);
      pl.facing = dir;
    } else {
      pl.vx = approach(pl.vx, 0, decel * dt);
    }

    // Прыжок: буфер нажатия + «койот-тайм»
    jumpBuffer = Math.max(0, jumpBuffer - dt);
    if (pl.onGround) pl.coyote = 0.12; else pl.coyote = Math.max(0, pl.coyote - dt);
    if (jumpBuffer > 0 && (pl.onGround || pl.coyote > 0)) {
      pl.vy = -JUMP_SPEED;
      pl.onGround = false;
      pl.standingOn = null;
      pl.coyote = 0;
      jumpBuffer = 0;
      pl.landSquash = 0;
      Sound.jump();
      spawnParticles(pl.x + pl.w / 2, pl.y + pl.h, '#ffffff', 6, { speed: 90, up: 30, gravity: 250, life: 0.4, size: 4 });
    }
    if (!keys.jump && pl.vy < -330) pl.vy += GRAVITY * 1.35 * dt;

    pl.vy = Math.min(pl.vy + GRAVITY * dt, MAX_FALL);
    pl.prevX = pl.x;
    pl.prevY = pl.y;

    // Движение по X и столкновения со стенами
    pl.x += pl.vx * dt;
    for (const p of level.platforms) {
      if (!isSolid(p) || !overlap(pl, p)) continue;
      if (pl.vx > 0) pl.x = p.x - pl.w;
      else if (pl.vx < 0) pl.x = p.x + p.w;
      else if ((p.dx || 0) > 0) pl.x = p.x + p.w;
      else if ((p.dx || 0) < 0) pl.x = p.x - pl.w;
      pl.vx = 0;
    }
    pl.x = clamp(pl.x, 0, level.width - pl.w);

    // Движение по Y и приземление
    pl.onGround = false;
    pl.standingOn = null;
    pl.y += pl.vy * dt;
    for (const p of level.platforms) {
      if (!isSolid(p) || !overlap(pl, p)) continue;
      const tol = 16 + Math.max(0, p.dy || 0);
      if (pl.vy >= 0 && pl.prevY + pl.h <= p.y + tol) {
        const impact = pl.vy;
        pl.y = p.y - pl.h;
        pl.vy = 0;
        pl.onGround = true;
        pl.standingOn = p;
        if (impact > 420) {
          pl.landSquash = Math.min(1, impact / 1300);
          if (impact > 760) {
            spawnParticles(pl.x + pl.w / 2, p.y, '#ffffff', 8, { speed: 110, up: 20, gravity: 260, life: 0.4, size: 4 });
          }
        }
        if (p.type === 'crumble' && p.crumbleT == null) p.crumbleT = 0.6;
      } else if (pl.vy < 0) {
        pl.y = p.y + p.h;
        pl.vy = 0;
      }
    }

    // Падение в пропасть / лаву
    if (pl.y > 860) {
      damagePlayer(1, null);
      if (state === 'playing') respawnAtCheckpoint();
      return;
    }

    // Анимация бега и пыль из-под ног
    if (pl.onGround && Math.abs(pl.vx) > 30) pl.runPhase += dt * Math.abs(pl.vx) * 0.052;
    pl.dustT = (pl.dustT || 0) - dt;
    if (pl.onGround && Math.abs(pl.vx) > 190 && pl.dustT <= 0) {
      pl.dustT = 0.14;
      spawnParticles(pl.x + pl.w / 2 - pl.facing * 12, pl.y + pl.h - 3, '#ffffff', 1, { speed: 35, up: 10, gravity: 120, life: 0.4, size: 4 });
    }
  }

  function completeLevel() {
    if (state !== 'playing') return;
    levelBonus = 300 + Math.max(0, 150 - Math.floor(levelTime) * 2);
    totalScore += levelBonus;
    updateHud();
    cancelJumpAndKeys();
    Sound.stopMusic();
    spawnParticles(player.x + player.w / 2, player.y + 40, '#ffe36d', 30, { speed: 340, up: 200, life: 1.2, size: 6, square: true });
    if (levelIndex >= levelDefs.length - 1) {
      Sound.victory();
      setState('victory');
      showVictoryOverlay();
    } else {
      Sound.levelClear();
      setState('levelcomplete');
      showLevelCompleteOverlay();
    }
  }

  const SLIME_HEX = { green: '#58df62', ice: '#6cdaff', purple: '#aa6bff', mini: '#ff69cb' };

  function updatePickups() {
    const pcx = player.x + player.w / 2, pcy = player.y + player.h / 2;
    for (const c of level.coins) {
      if (c.taken) continue;
      const dx = c.x - pcx, dy = c.y - pcy;
      if (dx * dx + dy * dy < 36 * 36) {
        c.taken = true;
        totalCoins++;
        totalScore += 10;
        Sound.coin();
        spawnParticles(c.x, c.y, '#ffd23f', 6, { speed: 150, up: 60, life: 0.55, size: 4 });
        spawnText(c.x, c.y - 18, '+10', '#ffe36d');
        updateHud();
      }
    }
    for (const h of level.hearts) {
      if (h.taken) continue;
      const dx = h.x - pcx, dy = h.y - pcy;
      if (dx * dx + dy * dy < 38 * 38) {
        h.taken = true;
        if (player.hp < player.maxHp) {
          player.hp++;
          spawnText(h.x, h.y - 18, '+1 ♥', '#ff9db0');
        } else {
          totalScore += 25;
          spawnText(h.x, h.y - 18, '+25', '#ffe36d');
        }
        Sound.heart();
        spawnParticles(h.x, h.y, '#ff4d6d', 8, { speed: 170, up: 80, life: 0.6, size: 4 });
        updateHud(true);
      }
    }
  }

  function updateCheckpoints() {
    const cx = player.x + player.w / 2, bottom = player.y + player.h;
    for (let i = 1; i < level.checkpoints.length; i++) {
      const c = level.checkpoints[i];
      if (c.active) continue;
      if (cx >= c.x - 10 && cx <= c.x + 44 && bottom >= c.y - 14 && bottom <= c.y + 18) {
        c.active = true;
        checkpoint = { x: c.x, surfaceY: c.y };
        totalScore += 20;
        updateHud();
        Sound.checkpoint();
        toast('Чекпоинт! +20 очков', 1500);
        spawnParticles(c.x, c.y - 60, '#3ee07a', 14, { speed: 190, up: 120, life: 0.7 });
        spawnText(c.x, c.y - 112, '+20', '#8bf06b');
      }
    }
  }

  function checkHazards() {
    for (const h of level.hazards) {
      if (h.type === 'lava') {
        if (overlap(player, { x: h.x, y: h.y + 8, w: h.w, h: h.h })) damagePlayer(1, null);
      } else {
        const rect = { x: h.x + 4, y: h.y + 4, w: h.w - 8, h: h.h - 4 };
        if (overlap(player, rect)) damagePlayer(1, h.x + h.w / 2);
      }
    }
  }

  function killSlime(s) {
    s.dead = true;
    s.deadT = 0;
    const pts = s.kind === 'mini' ? 30 : 50;
    totalScore += pts;
    player.vy = -BOUNCE_SPEED;
    player.onGround = false;
    player.standingOn = null;
    player.y = Math.min(player.y, s.y - player.h + 4);
    player.coyote = 0;
    cam.shake = Math.max(cam.shake, 3.5);
    Sound.stomp();
    spawnParticles(s.x + s.w / 2, s.y + s.h / 2, SLIME_HEX[s.kind] || '#58df62', 11, { speed: 230, up: 150 });
    spawnText(s.x + s.w / 2, s.y - 8, '+' + pts, '#ffe36d');
    updateHud();
  }

  function updateSlimes(dt) {
    for (const s of level.slimes) {
      if (s.dead) { s.deadT += dt; continue; }
      s.x += (s.dir || 1) * s.speed * dt;
      const maxLeft = s.maxX - s.w;
      if (s.x <= s.minX) { s.x = s.minX; s.dir = 1; }
      else if (s.x >= maxLeft) { s.x = maxLeft; s.dir = -1; }
      s.y = s.baseY - s.h;

      const box = { x: s.x + 5, y: s.y + 6, w: s.w - 10, h: s.h - 6 };
      if (!overlap(player, box)) continue;
      const stomp = player.vy >= 0 && player.prevY + player.h <= s.y + 24;
      if (stomp) killSlime(s);
      else damagePlayer(1, s.x + s.w / 2);
    }
  }

  function updateGoal() {
    const g = level.goal;
    if (!g || !g.open) return;
    const rect = { x: g.x + 10, y: g.y - 114, w: 64, h: 114 };
    if (overlap(player, rect)) completeLevel();
  }

  function activateBoss() {
    if (!boss || boss.active || boss.dead) return;
    boss.active = true;
    boss.onGround = true;
    boss.vx = 0;
    boss.vy = 0;
    boss.jumpTimer = 0.95;
    boss.jumpWindup = 0;
    const gate = level.platforms.find((p) => p.gate);
    if (gate) {
      gate.active = true;
      spawnParticles(gate.x + 16, gate.y + gate.h, '#ff7ee8', 22, { speed: 210, up: 260, life: 0.9 });
    }
    bossBar.classList.remove('hidden');
    updateBossBar();
    Sound.bossRoar();
    cam.shake = Math.max(cam.shake, 7);
    toast('Король слаймов! Прыгай ему на голову!', 3000);
  }

  function spawnBossMinions() {
    const a = level.arena;
    for (let i = 0; i < 2; i++) {
      const w = 48, h = 40;
      const x = clamp(boss.x + (i ? 74 : -74), a.left + 50, a.right - 110);
      level.slimes.push({
        x, y: GROUND_Y - h, w, h, minX: a.left + 40, maxX: a.right - 50,
        baseY: GROUND_Y, kind: 'mini', speed: 128, dir: i ? 1 : -1, dead: false,
        phase: Math.random() * TAU, deadT: 0
      });
      spawnParticles(x + w / 2, GROUND_Y - 20, '#ff69cb', 10, { speed: 190, up: 150 });
    }
    toast('Слаймы на подмоге!', 1400);
  }

  function hitBoss() {
    const b = boss;
    if (!b || b.dead || b.hurtT > 0) return;
    b.hp--;
    b.hurtT = 0.55;
    player.y = b.y - PLAYER_H + 4;
    player.vy = -BOUNCE_SPEED * 1.1;
    player.onGround = false;
    player.standingOn = null;
    player.coyote = 0;
    player.invuln = Math.max(player.invuln, 0.4);
    cam.shake = Math.max(cam.shake, 9);
    Sound.bossHit();
    totalScore += 100;
    spawnText(b.x + b.w / 2, b.y - 18, '-1  +100', '#ffe36d');
    spawnParticles(b.x + b.w / 2, b.y + 30, '#ffe36d', 14, { speed: 260, up: 160 });
    updateHud();
    updateBossBar();
    if (b.hp <= 0) killBoss();
  }

  function killBoss() {
    const b = boss;
    b.dead = true;
    b.deadT = 0;
    b.barHideT = 1.2;
    totalScore += 500;
    cam.shake = 14;
    Sound.bossDie();
    const bx = b.x + b.w / 2, by = b.y + b.h / 2;
    spawnParticles(bx, by, '#ffe36d', 30, { speed: 430, up: 220, life: 1.2, size: 6, square: true });
    spawnParticles(bx, by, '#d05cff', 30, { speed: 360, up: 220, life: 1.1, size: 6 });
    spawnParticles(bx, by, '#ff69cb', 20, { speed: 300, up: 200, life: 1.0, size: 5 });
    spawnText(bx, b.y - 26, '+500', '#ffe36d');
    // Мини-слаймы исчезают вместе с королём
    level.slimes.forEach((s) => {
      if (s.kind === 'mini' && !s.dead) {
        s.dead = true;
        s.deadT = 0;
        spawnParticles(s.x + s.w / 2, s.y + s.h / 2, '#ff69cb', 8, { speed: 190, up: 120 });
      }
    });
    const gate = level.platforms.find((p) => p.gate);
    if (gate) {
      gate.active = false;
      spawnParticles(gate.x + 16, gate.y + gate.h / 2, '#ff7ee8', 18, { speed: 210, up: 60 });
    }
    level.goal.open = true;
    if (level.arena) checkpoint = { x: level.arena.left + 150, surfaceY: GROUND_Y };
    updateHud();
    updateBossBar();
    toast('Король слаймов побеждён! Портал открыт!', 3000);
  }

  function updateBoss(dt) {
    if (!boss || boss.dead) {
      if (boss && boss.barHideT > 0) {
        boss.barHideT -= dt;
        if (boss.barHideT <= 0) bossBar.classList.add('hidden');
      }
      return;
    }
    const b = boss;
    if (!b.active) {
      if (player.x + player.w / 2 > b.triggerX) activateBoss();
      else return;
    }

    b.hurtT = Math.max(0, b.hurtT - dt);
    b.landT = Math.max(0, b.landT - dt * 3.6);

    if (b.jumpWindup > 0) {
      b.jumpWindup -= dt;
      if (b.jumpWindup <= 0) {
        const dir = Math.sign(player.x + player.w / 2 - (b.x + b.w / 2)) || 1;
        b.vy = -1120;
        b.vx = dir * 270;
        b.onGround = false;
        b.landT = 0;
        Sound.bossJump();
        spawnParticles(b.x + b.w / 2, b.groundY - 6, '#d9c2ff', 12, { speed: 200, up: 80 });
      }
    }

    if (!b.onGround) {
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.x = clamp(b.x, b.minLeft, b.maxLeft);
      if (b.y + b.h >= b.groundY) {
        b.y = b.groundY - b.h;
        b.vy = 0;
        b.vx = 0;
        b.onGround = true;
        b.landT = 1;
        b.jumpTimer = Math.max(0.62, 1.22 - (b.maxHp - b.hp) * 0.13);
        cam.shake = Math.max(cam.shake, 10);
        Sound.bossLand();
        spawnParticles(b.x + b.w / 2, b.groundY - 4, '#d9c2ff', 18, { speed: 300, up: 120 });
        spawnParticles(b.x + b.w / 2, b.groundY - 4, '#ff69cb', 10, { speed: 220, up: 100 });
        if (!b.spawned2 && b.hp <= b.maxHp - 2) { b.spawned2 = true; spawnBossMinions(); }
        if (!b.spawned4 && b.hp <= b.maxHp - 4) { b.spawned4 = true; spawnBossMinions(); }
      }
    } else {
      b.jumpTimer -= dt;
      if (b.jumpTimer <= 0 && b.jumpWindup <= 0) b.jumpWindup = 0.42;
    }

    // Контакт с Ильёй: сверху — урон боссу, сбоку — урон игроку
    if (b.hurtT > 0) return;
    const box = { x: b.x + 14, y: b.y + 10, w: b.w - 28, h: b.h - 10 };
    if (!overlap(player, box)) return;
    const stomp = player.vy >= 0 && player.prevY + player.h <= b.y + 40;
    if (stomp) hitBoss();
    else damagePlayer(1, b.x + b.w / 2);
  }

  function updateCamera(dt) {
    const lookAhead = player.facing * viewW * 0.025;
    const target = clamp(player.x + player.w / 2 - viewW * 0.42 + lookAhead, 0, Math.max(0, level.width - viewW));
    cam.x += (target - cam.x) * (1 - Math.exp(-6.5 * dt));
  }

  function update(dt) {
    levelTime += dt;
    totalTime += dt;

    // Платформы: движение и разрушение
    for (const p of level.platforms) {
      if (p.type === 'moving') {
        const ox = p.x, oy = p.y;
        const ph = (p.phase || 0) + worldTime * p.speed;
        if (p.axis === 'x') { p.x = p.baseX + Math.sin(ph) * p.amp; p.y = p.baseY; }
        else { p.x = p.baseX; p.y = p.baseY + Math.sin(ph) * p.amp; }
        p.dx = p.x - ox;
        p.dy = p.y - oy;
      } else {
        p.dx = 0;
        p.dy = 0;
      }
      if (p.type === 'crumble') {
        if (p.broken) {
          p.respawn -= dt;
          if (p.respawn <= 0) {
            p.broken = false;
            p.crumbleT = null;
            spawnParticles(p.x + p.w / 2, p.y + 8, '#e7c37a', 8, { speed: 120, up: 40 });
          }
        } else if (p.crumbleT !== null && p.crumbleT !== undefined) {
          p.crumbleT -= dt;
          if (p.crumbleT <= 0) {
            p.broken = true;
            p.respawn = 2.6;
            p.crumbleT = null;
            if (player.standingOn === p) { player.standingOn = null; player.onGround = false; }
            spawnParticles(p.x + p.w / 2, p.y + 12, '#e7c37a', 10, { speed: 160, up: 40 });
            Sound.crumble();
          }
        }
      }
    }

    // Движущаяся платформа везёт Илью с собой
    if (player.standingOn && player.standingOn.type === 'moving') {
      player.x += player.standingOn.dx || 0;
      player.y += player.standingOn.dy || 0;
    }

    updatePlayer(dt);
    if (state !== 'playing') return;
    checkHazards();
    if (state !== 'playing') return;
    updateSlimes(dt);
    if (state !== 'playing') return;
    updateBoss(dt);
    if (state !== 'playing') return;
    updatePickups();
    updateCheckpoints();
    updateGoal();
    if (state !== 'playing') return;

    updateParticles(dt);
    cam.shake = Math.max(0, cam.shake - dt * 34);
    updateCamera(dt);
    timerEl.textContent = formatTime(levelTime);
  }

  // ------------------------------------------------------------
  // Отрисовка сцены и главный цикл
  // ------------------------------------------------------------
  function renderScene(now) {
    const t = state === 'start' ? now : worldTime;
    const themeIdx = level ? levelIndex : 0;
    const camX = level ? cam.x : t * 26;
    drawBackground(themeIdx, camX, t);

    if (level) {
      const shx = cam.shake > 0 ? (Math.random() * 2 - 1) * cam.shake : 0;
      const shy = cam.shake > 0 ? (Math.random() * 2 - 1) * cam.shake : 0;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, (-cam.x + shx) * dpr * scale, shy * dpr * scale);

      // Тёмная толща земли под уровнем (видна на телефонах, где обзор выше)
      ctx.fillStyle = themeIdx === 0 ? '#3b2917' : (themeIdx === 1 ? '#142c52' : '#0e0519');
      ctx.fillRect(cam.x - 20, 789, viewW + 40, 240);

      // Лава в пропастях
      if (level.lava) for (const l of level.lava) drawLava(ctx, l.x, 664, l.w, 140, t);

      // Платформы
      for (const p of level.platforms) {
        if (p.gate) {
          if (p.active) {
            drawBlockOn(ctx, p.x, p.y, p.w, p.h, 'gate', t);
            ctx.save();
            ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 8);
            ctx.fillStyle = '#ffe0fb';
            for (let yy = p.y + 22; yy < p.y + p.h; yy += 38) ctx.fillRect(p.x + 4, yy, p.w - 8, 5);
            ctx.restore();
          }
          continue;
        }
        if (p.type === 'crumble') {
          if (p.broken) continue;
          const shake = p.crumbleT != null ? Math.sin(t * 70) * 2.2 : 0;
          drawBlockOn(ctx, p.x + shake, p.y, p.w, p.h, p.type, t);
          continue;
        }
        drawBlockOn(ctx, p.x, p.y, p.w, p.h, p.type, t);
      }

      // Чекпоинты, портал, монеты, сердца, шипы
      for (const c of level.checkpoints) drawCheckpoint(ctx, c, t);
      drawGoal(ctx, level.goal, t, level.goal.open);
      for (const c of level.coins) if (!c.taken) drawCoin(ctx, c, t);
      for (const h of level.hearts) if (!h.taken) drawHeartPickup(ctx, h, t);
      for (const h of level.hazards) if (h.type === 'spikes') drawSpikes(ctx, h);

      // Персонажи
      for (const s of level.slimes) drawSlime(ctx, s, t);
      if (boss) drawBoss(ctx, boss, t);
      if (player) {
        drawHeroOn(ctx, player.x + player.w / 2, player.y + player.h, 1, {
          vx: player.vx, vy: player.vy, onGround: player.onGround, facing: player.facing,
          runPhase: player.runPhase, invuln: player.invuln, landSquash: player.landSquash, t
        });
      }
      drawParticles(ctx);
    }

    drawWeather(themeIdx, t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = lastTs ? now - lastTs : 0.016;
    lastTs = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    if (state === 'playing' && level && player) {
      worldTime += dt;
      update(dt);
    }
    if (state === 'start') drawPreview(now);
    else if (state === 'victory') drawCup(now);
    renderScene(now);
  }

  // ------------------------------------------------------------
  // Управление
  // ------------------------------------------------------------
  function markTouch() {
    if (isTouch) return;
    isTouch = true;
    document.body.classList.add('is-touch');
    resize();
    updateRotateHint();
  }

  function toggleSound() {
    soundOn = !soundOn;
    Sound.setVolume(soundOn);
    soundBtn.classList.toggle('muted', !soundOn);
    soundBtn.setAttribute('aria-label', soundOn ? 'Выключить звук' : 'Включить звук');
    soundBtn.title = soundOn ? 'Звук: вкл' : 'Звук: выкл';
    if (soundOn) {
      Sound.ensure();
      if (state === 'playing') Sound.startMusic();
    }
  }

  overlay.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn) handleAction(btn.dataset.action);
  });

  pauseBtn.addEventListener('click', () => {
    if (state === 'playing' || state === 'paused') togglePause();
  });

  soundBtn.addEventListener('click', toggleSound);

  const GAME_CODES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW'];

  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (state === 'playing' && (GAME_CODES.includes(c) || c === 'KeyP' || c === 'Escape' || c === 'KeyM')) e.preventDefault();
    if (state === 'playing' || state === 'start') { if (soundOn) Sound.ensure(); }
    if (c === 'ArrowLeft' || c === 'KeyA') keys.left = true;
    if (c === 'ArrowRight' || c === 'KeyD') keys.right = true;
    if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') {
      if (state === 'playing' && !keys.jump) jumpBuffer = 0.14;
      keys.jump = true;
    }
    if ((c === 'KeyP' || c === 'Escape') && !e.repeat) {
      if (state === 'playing' || state === 'paused') { e.preventDefault(); togglePause(); }
    }
    if (c === 'KeyM' && !e.repeat) toggleSound();
    if (c === 'Enter' && !e.repeat) {
      if (state === 'start') { e.preventDefault(); handleAction('start'); }
      else if (state === 'paused') { e.preventDefault(); resumeGame(); }
      else if (state === 'levelcomplete') { e.preventDefault(); handleAction('next'); }
      else if (state === 'dead') { e.preventDefault(); continueFromCheckpoint(); }
      else if (state === 'victory') { e.preventDefault(); startGame(); }
    }
  });

  window.addEventListener('keyup', (e) => {
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') keys.left = false;
    if (c === 'ArrowRight' || c === 'KeyD') keys.right = false;
    if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') keys.jump = false;
  });

  window.addEventListener('blur', resetKeys);

  function bindTouchButton(btn, prop) {
    const down = (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch') markTouch();
      btn.classList.add('pressed');
      if (prop === 'jump') {
        keys.jump = true;
        if (state === 'playing') jumpBuffer = 0.16;
      } else {
        keys[prop] = true;
      }
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    };
    const up = (e) => {
      e.preventDefault();
      btn.classList.remove('pressed');
      keys[prop] = false;
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', () => { btn.classList.remove('pressed'); keys[prop] = false; });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindTouchButton(document.getElementById('btn-left'), 'left');
  bindTouchButton(document.getElementById('btn-right'), 'right');
  bindTouchButton(document.getElementById('btn-jump'), 'jump');

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') markTouch();
    if (soundOn) Sound.ensure();
  }, true);

  document.addEventListener('contextmenu', (e) => {
    if (state === 'playing') e.preventDefault();
  });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetKeys();
      if (state === 'playing') togglePause();
    }
  });

  // ------------------------------------------------------------
  // Размеры и запуск
  // ------------------------------------------------------------
  function resize() {
    cssW = Math.max(300, window.innerWidth);
    cssH = Math.max(300, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    // На телефоне в горизонтальной ориентации показываем чуть больше пространства сверху и снизу,
    // чтобы экранные кнопки не перекрывали Илью и землю.
    const tallTouchView = isTouch && cssW > cssH;
    const viewUnits = tallTouchView ? 860 : VIEW_H;
    scale = cssH / viewUnits;
    viewW = cssW / scale;
    if (level && player) cam.x = clamp(cam.x, 0, Math.max(0, level.width - viewW));
    if (level && player) updateCamera(1);
    updateRotateHint();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));

  levelDefs = buildLevels();

  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (coarse || (navigator.maxTouchPoints > 0 && !fine)) {
    isTouch = true;
    document.body.classList.add('is-touch');
  }

  // Небольшой отладочный интерфейс (не влияет на игру)
  window.__ilya = {
    get state() { return state; },
    get player() { return player; },
    get level() { return level; },
    get boss() { return boss; },
    get levelIndex() { return levelIndex; },
    goToLevel(i) { loadLevel(i); enterPlaying(false); },
    teleport(x) {
      if (!player) return;
      player.x = x; player.y = GROUND_Y - PLAYER_H - 2; player.vx = 0; player.vy = 0;
      checkpoint = { x: player.x + PLAYER_W / 2, surfaceY: GROUND_Y };
      cam.x = clamp(player.x - viewW * 0.42, 0, Math.max(0, level.width - viewW));
    },
    setKeys(obj) { Object.assign(keys, obj); },
    step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) {
        if (state === 'playing' && level && player) { worldTime += dt; update(dt); }
      }
    },
    hitBoss
  };

  resize();
  setState('start');
  showStartOverlay();
  requestAnimationFrame(frame);
})();
