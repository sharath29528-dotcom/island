(() => {
  'use strict';

  // --- DOM References ---
  const bgCanvas = document.getElementById('cyclotron-bg');
  const bgCtx = bgCanvas.getContext('2d');

  const homeScreen = document.getElementById('home-screen');
  const gameScreen = document.getElementById('game-screen');
  const gameCanvas = document.getElementById('game-canvas');
  const gameCtx = gameCanvas.getContext('2d');

  const btnPlay = document.getElementById('btn-play');
  const btnLevels = document.getElementById('btn-levels');
  const btnHowToPlay = document.getElementById('btn-how-to-play');
  const btnSettings = document.getElementById('btn-settings');
  const btnBackHome = document.getElementById('btn-back-home');

  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalLevels = document.getElementById('modal-levels');
  const modalHowToPlay = document.getElementById('modal-how-to-play');
  const modalSettings = document.getElementById('modal-settings');

  const settingBgAnim = document.getElementById('setting-bg-anim');
  const settingGlow = document.getElementById('setting-glow');
  const settingSfx = document.getElementById('setting-sfx');

  // --- State & Settings ---
  const SETTINGS_KEY = 'halflife_capstan_settings_v1';
  const state = {
    bgAnim: true,
    glow: true,
    sfx: true,
    activeModal: null,
    audioCtx: null,
  };

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      if (saved && typeof saved === 'object') {
        state.bgAnim = saved.bgAnim !== false;
        state.glow = saved.glow !== false;
        state.sfx = saved.sfx !== false;
      }
    } catch {
      // Ignore storage errors
    }
    settingBgAnim.checked = state.bgAnim;
    settingGlow.checked = state.glow;
    settingSfx.checked = state.sfx;
    applySettings();
  }

  function saveSettings() {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          bgAnim: state.bgAnim,
          glow: state.glow,
          sfx: state.sfx,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function applySettings() {
    document.body.classList.toggle('no-glow', !state.glow);
  }

  // --- Subtle Web Audio UI Click ---
  function playUiTone(freq = 540, duration = 0.05) {
    if (!state.sfx) return;
    try {
      if (!state.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        state.audioCtx = new AudioCtx();
      }
      if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume();
      }
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, state.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.04, state.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, state.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start();
      osc.stop(state.audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors
    }
  }

  // --- Cyclotron Background Animation ---
  const particles = [];
  const PARTICLE_COUNT = 42;

  function initParticles() {
    particles.length = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        angle: Math.random() * Math.PI * 2,
        radiusFactor: 0.16 + Math.random() * 0.34,
        speed: (0.0025 + Math.random() * 0.0065) * (Math.random() < 0.5 ? 1 : -1),
        size: 1.4 + Math.random() * 2.2,
        hue: Math.random() < 0.78 ? '0, 240, 255' : '255, 184, 0',
      });
    }
  }

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    bgCanvas.width = Math.floor(window.innerWidth * dpr);
    bgCanvas.height = Math.floor(window.innerHeight * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!gameScreen.hidden) {
      const rect = gameCanvas.parentElement.getBoundingClientRect();
      gameCanvas.width = Math.floor(rect.width * dpr);
      gameCanvas.height = Math.floor(rect.height * dpr);
      gameCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGameCanvasPlaceholder(rect.width, rect.height);
    }
  }

  let ringRotation = 0;

  function drawCyclotronBackground() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.48;

    bgCtx.clearRect(0, 0, w, h);

    // Subtle radial core glow
    const coreGrad = bgCtx.createRadialGradient(cx, cy, 0, cx, cy, maxR * 1.1);
    coreGrad.addColorStop(0, 'rgba(0, 240, 255, 0.11)');
    coreGrad.addColorStop(0.45, 'rgba(0, 110, 180, 0.05)');
    coreGrad.addColorStop(1, 'rgba(5, 8, 15, 0)');
    bgCtx.fillStyle = coreGrad;
    bgCtx.fillRect(0, 0, w, h);

    // Concentric cyclotron rings
    const ringRadii = [0.22, 0.38, 0.56, 0.74, 0.92];
    ringRadii.forEach((factor, idx) => {
      const r = maxR * factor;
      bgCtx.save();
      bgCtx.translate(cx, cy);
      bgCtx.rotate(ringRotation * (idx % 2 === 0 ? 1 : -0.7));
      bgCtx.beginPath();
      bgCtx.arc(0, 0, r, 0, Math.PI * 2);
      bgCtx.strokeStyle = idx % 2 === 0 ? 'rgba(0, 240, 255, 0.16)' : 'rgba(0, 160, 255, 0.1)';
      bgCtx.lineWidth = idx === 2 ? 1.5 : 1;
      bgCtx.setLineDash(idx % 2 === 0 ? [14, 10] : [4, 12]);
      bgCtx.stroke();
      bgCtx.restore();
    });

    // Orbiting particles
    for (const p of particles) {
      if (state.bgAnim) {
        p.angle += p.speed;
      }
      const r = maxR * p.radiusFactor * 1.9;
      const x = cx + Math.cos(p.angle) * r;
      const y = cy + Math.sin(p.angle) * r;

      bgCtx.beginPath();
      bgCtx.arc(x, y, p.size, 0, Math.PI * 2);
      bgCtx.fillStyle = `rgba(${p.hue}, 0.85)`;
      if (state.glow) {
        bgCtx.shadowColor = `rgba(${p.hue}, 0.9)`;
        bgCtx.shadowBlur = 10;
      } else {
        bgCtx.shadowBlur = 0;
      }
      bgCtx.fill();
    }
    bgCtx.shadowBlur = 0;

    if (state.bgAnim) {
      ringRotation += 0.0018;
    }

    requestAnimationFrame(drawCyclotronBackground);
  }

  // --- Prepared Gameplay Canvas (Phase 1 Grid) ---
  function drawGameCanvasPlaceholder(width, height) {
    gameCtx.clearRect(0, 0, width, height);
    gameCtx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
    gameCtx.lineWidth = 1;

    const step = 48;
    for (let x = 0; x <= width; x += step) {
      gameCtx.beginPath();
      gameCtx.moveTo(x, 0);
      gameCtx.lineTo(x, height);
      gameCtx.stroke();
    }
    for (let y = 0; y <= height; y += step) {
      gameCtx.beginPath();
      gameCtx.moveTo(0, y);
      gameCtx.lineTo(width, y);
      gameCtx.stroke();
    }
  }

  // --- Screen & Modal Navigation ---
  function showGameScreen() {
    playUiTone(680, 0.07);
    homeScreen.hidden = true;
    gameScreen.hidden = false;
    resizeCanvases();
  }

  function showHomeScreen() {
    playUiTone(460, 0.06);
    gameScreen.hidden = true;
    homeScreen.hidden = false;
  }

  function openModal(modalEl) {
    playUiTone(580, 0.05);
    [modalLevels, modalHowToPlay, modalSettings].forEach((m) => {
      m.hidden = m !== modalEl;
    });
    modalBackdrop.hidden = false;
    state.activeModal = modalEl;
  }

  function closeModal() {
    if (!state.activeModal) return;
    playUiTone(420, 0.04);
    modalBackdrop.hidden = true;
    state.activeModal.hidden = true;
    state.activeModal = null;
  }

  // --- Event Listeners ---
  btnPlay.addEventListener('click', showGameScreen);
  btnLevels.addEventListener('click', () => openModal(modalLevels));
  btnHowToPlay.addEventListener('click', () => openModal(modalHowToPlay));
  btnSettings.addEventListener('click', () => openModal(modalSettings));
  btnBackHome.addEventListener('click', showHomeScreen);

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) {
      closeModal();
    }
  });

  document.querySelectorAll('.modal-close, .modal-action-btn').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  document.querySelectorAll('.level-tile.unlocked').forEach((tile) => {
    tile.addEventListener('click', () => {
      closeModal();
      showGameScreen();
    });
  });

  settingBgAnim.addEventListener('change', () => {
    state.bgAnim = settingBgAnim.checked;
    playUiTone(520, 0.04);
    saveSettings();
  });

  settingGlow.addEventListener('change', () => {
    state.glow = settingGlow.checked;
    applySettings();
    playUiTone(520, 0.04);
    saveSettings();
  });

  settingSfx.addEventListener('change', () => {
    state.sfx = settingSfx.checked;
    playUiTone(520, 0.04);
    saveSettings();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.activeModal) {
      closeModal();
    }
  });

  window.addEventListener('resize', resizeCanvases);

  // --- Initialize ---
  loadSettings();
  initParticles();
  resizeCanvases();
  requestAnimationFrame(drawCyclotronBackground);
})();
