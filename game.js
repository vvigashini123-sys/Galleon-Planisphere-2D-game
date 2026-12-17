(() => {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 540;
  const canvas = document.querySelector("#game-canvas");
  const context = canvas.getContext("2d");
  const overlay = document.querySelector("#game-overlay");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayCopy = document.querySelector("#overlay-copy");
  const startButton = document.querySelector("#start-button");
  const buttonLabel = startButton.querySelector(".button-label");
  const pauseButton = document.querySelector("#pause-button");
  const menuButton = document.querySelector("#menu-button");
  const levelName = document.querySelector("#level-name");
  const starCount = document.querySelector("#star-count");
  const homeScreen = document.querySelector("#home-screen");
  const gameScreen = document.querySelector("#game-screen");
  const mainMenu = document.querySelector("#main-menu");
  const levelSelection = document.querySelector("#level-selection");
  const instructionsPage = document.querySelector("#instructions-page");
  const levelGrid = document.querySelector("#level-grid");
  const soundButton = document.querySelector("#sound-button");
  const soundIcon = document.querySelector("#sound-icon");
  const soundLabel = document.querySelector("#sound-label");

  const levels = [
    { name: "The First Meridian", stars: 5, color: "#e7bd72" },
    { name: "The Saffron Current", stars: 6, color: "#edaa73" },
    { name: "The Whale's Road", stars: 7, color: "#8cc9c1" },
    { name: "The Drowned Compass", stars: 8, color: "#9bb6e8" },
    { name: "The Lantern Sea", stars: 9, color: "#efcb81" },
    { name: "The Far Blue", stars: 10, color: "#80c9df" },
    { name: "The Cartographer's Veil", stars: 11, color: "#c6a9dc" },
    { name: "The Moonlit Reach", stars: 12, color: "#a9c5e7" },
    { name: "The Uncharted", stars: 13, color: "#e4a8a0" },
    { name: "The Celestial Galleon", stars: 15, color: "#f0d48e" }
  ];

  function readUnlockedLevel() {
    const savedLevel = Number.parseInt(window.localStorage.getItem("galleon-planisphere-level"), 10);
    return Number.isInteger(savedLevel) ? Math.max(0, Math.min(levels.length - 1, savedLevel)) : 0;
  }

  const state = {
    phase: "menu",
    levelIndex: 0,
    unlockedLevel: readUnlockedLevel(),
    collected: 0,
    ship: { x: WIDTH / 2, y: HEIGHT / 2, speed: 210, heading: 0 },
    stars: [],
    keys: new Set(),
    lastFrame: 0,
    elapsed: 0,
    randomSeed: 1,
    overlayAction: null,
    soundEnabled: true,
    audioContext: null
  };

  const random = () => {
    state.randomSeed = (state.randomSeed * 16807) % 2147483647;
    return (state.randomSeed - 1) / 2147483646;
  };

  function currentLevel() {
    return levels[state.levelIndex];
  }

  function updateHud() {
    levelName.textContent = `${currentLevel().name} · ${state.levelIndex + 1} / ${levels.length}`;
    starCount.textContent = `${state.collected} / ${currentLevel().stars}`;
  }

  function setMenuPage(page) {
    homeScreen.hidden = false;
    gameScreen.hidden = true;
    mainMenu.hidden = page !== "main";
    levelSelection.hidden = page !== "levels";
    instructionsPage.hidden = page !== "instructions";
    state.phase = page === "levels" ? "level-selection" : page === "instructions" ? "instructions" : "menu";
    state.keys.clear();
  }

  function saveUnlockedLevel() {
    try {
      window.localStorage.setItem("galleon-planisphere-level", String(state.unlockedLevel));
    } catch (error) {
      if (!(error instanceof DOMException) || !["SecurityError", "QuotaExceededError"].includes(error.name)) {
        throw error;
      }
      console.warn("Could not save level progress in this browser.", error);
    }
  }

  function renderLevelSelection() {
    levelGrid.replaceChildren();
    levels.forEach((level, index) => {
      const unlocked = index <= state.unlockedLevel;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "level-card";
      button.disabled = !unlocked;
      button.setAttribute("aria-label", `Level ${index + 1}: ${level.name}${unlocked ? ", unlocked" : ", locked"}`);

      const number = document.createElement("span");
      number.className = "level-card-number";
      number.textContent = String(index + 1).padStart(2, "0");

      const name = document.createElement("span");
      name.className = "level-card-name";
      name.textContent = level.name;

      const status = document.createElement("span");
      status.className = "level-card-lock";
      status.textContent = unlocked ? "OPEN" : "LOCKED";
      button.append(number, name, status);
      if (unlocked) button.addEventListener("click", () => launchLevel(index));
      levelGrid.append(button);
    });
  }

  function updateSoundButton() {
    soundButton.setAttribute("aria-pressed", String(state.soundEnabled));
    soundButton.setAttribute("aria-label", `Sound ${state.soundEnabled ? "on" : "off"}`);
    soundLabel.textContent = `Sound ${state.soundEnabled ? "On" : "Off"}`;
    soundIcon.textContent = state.soundEnabled ? "♫" : "♪";
  }

  function playSound(frequency, duration) {
    if (!state.soundEnabled) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!state.audioContext) state.audioContext = new AudioContext();
    if (state.audioContext.state === "suspended") state.audioContext.resume();

    const oscillator = state.audioContext.createOscillator();
    const gain = state.audioContext.createGain();
    const now = state.audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.12, now + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(state.audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function resetLevel() {
    state.collected = 0;
    state.ship.x = WIDTH / 2;
    state.ship.y = HEIGHT / 2;
    state.ship.heading = 0;
    state.randomSeed = state.levelIndex + 17;
    state.stars = Array.from({ length: currentLevel().stars }, () => ({
      x: 65 + random() * (WIDTH - 130),
      y: 65 + random() * (HEIGHT - 130),
      phase: random() * Math.PI * 2,
      collected: false
    }));
    updateHud();
  }

  function showOverlay(title, copy, buttonText, action) {
    overlayTitle.textContent = title;
    overlayCopy.textContent = copy;
    buttonLabel.textContent = buttonText;
    state.overlayAction = action;
    overlay.classList.remove("is-hidden");
  }

  function beginLevel() {
    resetLevel();
    state.phase = "playing";
    overlay.classList.add("is-hidden");
    homeScreen.hidden = true;
    gameScreen.hidden = false;
    pauseButton.setAttribute("aria-label", "Pause game");
  }

  function launchLevel(index) {
    if (index > state.unlockedLevel || index < 0 || index >= levels.length) return;
    state.levelIndex = index;
    beginLevel();
  }

  function returnToMenu(page) {
    state.keys.clear();
    setMenuPage(page || "main");
  }

  function finishLevel() {
    state.unlockedLevel = Math.max(state.unlockedLevel, Math.min(state.levelIndex + 1, levels.length - 1));
    saveUnlockedLevel();
    playSound(880, .28);
    if (state.levelIndex === levels.length - 1) {
      state.phase = "victory";
      showOverlay("The stars are yours.", "You have charted all ten celestial seas. The horizon is only the beginning.", "Sail again", () => {
        returnToMenu("main");
      });
      return;
    }

    state.phase = "level-complete";
    showOverlay("A new sea calls.", `${currentLevel().name} is charted. Set sail for the next horizon.`, "Continue voyage", () => {
      launchLevel(state.levelIndex + 1);
    });
  }

  function togglePause() {
    if (state.phase === "playing") {
      state.phase = "paused";
      showOverlay("The tide is still.", "Take a moment. Your stars will wait.", "Resume voyage", togglePause);
      pauseButton.setAttribute("aria-label", "Resume game");
    } else if (state.phase === "paused") {
      state.phase = "playing";
      overlay.classList.add("is-hidden");
      pauseButton.setAttribute("aria-label", "Pause game");
    }
  }

  function update(delta) {
    if (state.phase !== "playing") return;
    const horizontal = Number(state.keys.has("ArrowRight") || state.keys.has("d")) -
      Number(state.keys.has("ArrowLeft") || state.keys.has("a"));
    const vertical = Number(state.keys.has("ArrowDown") || state.keys.has("s")) -
      Number(state.keys.has("ArrowUp") || state.keys.has("w"));
    const magnitude = Math.hypot(horizontal, vertical);

    if (magnitude) {
      const dx = horizontal / magnitude;
      const dy = vertical / magnitude;
      state.ship.x = Math.max(28, Math.min(WIDTH - 28, state.ship.x + dx * state.ship.speed * delta));
      state.ship.y = Math.max(36, Math.min(HEIGHT - 28, state.ship.y + dy * state.ship.speed * delta));
      state.ship.heading = Math.atan2(dy, dx);
    }

    for (const star of state.stars) {
      if (star.collected) continue;
      if (Math.hypot(star.x - state.ship.x, star.y - state.ship.y) < 27) {
        star.collected = true;
        state.collected += 1;
        playSound(560 + state.collected * 50, .12);
        updateHud();
        if (state.collected === currentLevel().stars) finishLevel();
      }
    }
  }

  function drawBackground() {
    const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#102b3b");
    sky.addColorStop(.55, "#143b46");
    sky.addColorStop(1, "#0b2936");
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    for (let i = 0; i < 95; i += 1) {
      const x = (i * 193 + 37) % WIDTH;
      const y = (i * 83 + 23) % 290;
      const twinkle = .35 + .35 * Math.sin(state.elapsed * 1.4 + i);
      context.globalAlpha = twinkle;
      context.fillStyle = i % 9 === 0 ? currentLevel().color : "#d9e7dd";
      context.beginPath();
      context.arc(x, y, i % 11 === 0 ? 1.7 : 1, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    context.save();
    context.strokeStyle = "rgba(201, 220, 202, .10)";
    context.lineWidth = 1;
    for (let row = 0; row < 7; row += 1) {
      const y = 305 + row * 38;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(250, y - 15, 640, y + 15, WIDTH, y - 4);
      context.stroke();
    }
    context.restore();

    context.save();
    context.setLineDash([5, 9]);
    context.strokeStyle = "rgba(231, 189, 114, .2)";
    context.beginPath();
    context.arc(WIDTH / 2, HEIGHT / 2, 205, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawStar(star) {
    if (star.collected) return;
    const pulse = 1 + .15 * Math.sin(state.elapsed * 3 + star.phase);
    context.save();
    context.translate(star.x, star.y);
    context.shadowColor = currentLevel().color;
    context.shadowBlur = 18;
    context.fillStyle = currentLevel().color;
    context.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const radius = (point % 2 === 0 ? 10 : 4) * pulse;
      const angle = -Math.PI / 2 + point * Math.PI / 5;
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawShip() {
    const { x, y, heading } = state.ship;
    context.save();
    context.translate(x, y);
    context.rotate(heading);
    context.shadowColor = "rgba(0, 0, 0, .4)";
    context.shadowBlur = 12;
    context.fillStyle = "#d8c49a";
    context.beginPath();
    context.moveTo(21, 0);
    context.lineTo(-13, -12);
    context.lineTo(-8, 0);
    context.lineTo(-13, 12);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "#72533c";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-4, 0);
    context.lineTo(-4, -10);
    context.lineTo(11, 0);
    context.closePath();
    context.stroke();
    context.restore();
  }

  function render() {
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    for (const star of state.stars) drawStar(star);
    drawShip();
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    render();
  }

  function frame(timestamp) {
    const delta = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, .05) : 0;
    state.lastFrame = timestamp;
    state.elapsed += delta;
    update(delta);
    render();
    window.requestAnimationFrame(frame);
  }

  startButton.addEventListener("click", () => state.overlayAction?.());
  pauseButton.addEventListener("click", togglePause);
  menuButton.addEventListener("click", () => returnToMenu("main"));
  document.querySelector("#play-button").addEventListener("click", () => launchLevel(state.unlockedLevel));
  document.querySelector("#levels-button").addEventListener("click", () => {
    renderLevelSelection();
    setMenuPage("levels");
  });
  document.querySelector("#instructions-button").addEventListener("click", () => setMenuPage("instructions"));
  document.querySelectorAll("[data-menu-back]").forEach((button) => {
    button.addEventListener("click", () => setMenuPage("main"));
  });
  soundButton.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    updateSoundButton();
    if (state.soundEnabled) playSound(660, .1);
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(key)) event.preventDefault();
    if (key === "p") togglePause();
    if (key === "Escape") {
      if (state.phase === "playing" || state.phase === "paused") togglePause();
      else if (state.phase === "level-selection" || state.phase === "instructions") setMenuPage("main");
    }
    state.keys.add(key);
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    state.keys.delete(key);
  });
  window.addEventListener("blur", () => state.keys.clear());
  window.addEventListener("resize", resizeCanvas);

  updateSoundButton();
  setMenuPage("main");
  updateHud();
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
