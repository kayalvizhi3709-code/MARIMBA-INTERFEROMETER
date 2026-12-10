"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
  throw new Error("Canvas 2D is unavailable.");
}

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;
const STORAGE_KEY = "marimba-interferometer-progress";
const LEVELS = [
  { name: "FIRST RESONANCE", nodes: 2, splitters: 2, target: "OPPOSE PHASES", moveLimit: null },
  { name: "CRUMBLING RHYTHM", nodes: 2, splitters: 2, target: "CROSS THE FRACTURE", moveLimit: 30 },
  { name: "HARMONIC NETWORK", nodes: 3, splitters: 3, target: "SYNC THREE CHANNELS", moveLimit: 36 },
  { name: "OFF-BEAT CHAOS", nodes: 3, splitters: 4, target: "SURVIVE THE CADENCE", moveLimit: 42 },
  { name: "MASTER RESONANCE", nodes: 4, splitters: 5, target: "STABILIZE THE ARRAY", moveLimit: 50 },
];

class AudioEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.ambientStarted = false;
  }

  ensure() {
    if (this.context) {
      if (this.context.state === "suspended") {
        this.context.resume().catch(() => {});
      }
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    try {
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : 0.22;
      this.master.connect(this.context.destination);
      this.startAmbient();
    } catch (error) {
      console.warn("Audio could not be initialized.", error);
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(
        muted ? 0 : 0.22,
        this.context.currentTime,
        0.03,
      );
    }
  }

  tone(frequency, duration, type = "sine", volume = 0.18, delay = 0) {
    if (!this.context || !this.master || this.muted) {
      return;
    }
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  noise(duration, volume = 0.12) {
    if (!this.context || !this.master || this.muted) {
      return;
    }
    const length = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    }
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  startAmbient() {
    if (!this.context || !this.master || this.ambientStarted) {
      return;
    }
    this.ambientStarted = true;
    [110, 164.81, 220].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.value = index === 0 ? 0.035 : 0.018;
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start();
    });
  }

  mallet() {
    this.tone(220, 0.34, "sine", 0.24);
    this.tone(440, 0.22, "triangle", 0.12, 0.02);
  }

  wave() {
    this.tone(330, 0.18, "sine", 0.12);
    this.tone(495, 0.13, "triangle", 0.08, 0.04);
  }

  success() {
    [392, 523.25, 659.25].forEach((frequency, index) => {
      this.tone(frequency, 0.5, "sine", 0.16, index * 0.09);
    });
  }

  warning() {
    this.tone(155, 0.22, "sawtooth", 0.14);
    this.tone(116, 0.28, "square", 0.08, 0.12);
  }

  collapse() {
    this.noise(0.42, 0.18);
    this.tone(70, 0.45, "sawtooth", 0.12);
  }

  victory() {
    [261.63, 329.63, 392, 523.25, 659.25].forEach((frequency, index) => {
      this.tone(frequency, 0.72, "triangle", 0.14, index * 0.13);
    });
  }

  defeat() {
    [220, 196, 146.83].forEach((frequency, index) => {
      this.tone(frequency, 0.38, "sawtooth", 0.11, index * 0.15);
    });
  }
}

class MarimbaInterferometer {
  constructor() {
    this.canvas = canvas;
    this.ctx = ctx;
    this.state = "boot";
    this.lastTime = performance.now();
    this.elapsed = 0;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.selectedLevel = 1;
    this.unlockedLevel = this.loadProgress();
    this.showInstructions = false;
    this.showSettings = false;
    this.muted = false;
    this.pointer = { x: 0, y: 0, down: false };
    this.menuButtons = [];
    this.player = {
      x: 240,
      y: 520,
      targetX: 240,
      targetY: 520,
      radius: 17,
      facing: 1,
      moveTime: 0,
    };
    this.moves = 0;
    this.totalMoves = 0;
    this.totalTime = 0;
    this.totalScore = 0;
    this.levelsCompleted = 0;
    this.adjustments = 0;
    this.correctAdjustments = 0;
    this.levelScore = 0;
    this.levelAccuracy = 100;
    this.performanceRating = "S";
    this.audio = new AudioEngine();
    this.network = null;
    this.selectedSplitter = null;
    this.waveEngine = null;
    this.levelStartedAt = 0;
    this.cancellationHold = 0;
    this.tutorialVisible = true;
    this.levelCompleteButtons = [];
    this.unstableTiles = [];
    this.dampeners = [];
    this.movingObstacles = [];
    this.gameOverReason = "";
    this.hazardFeedback = "";
    this.hazardFeedbackTimer = 0;
    this.particles = [];
    this.visualPulse = 0;
    this.victoryButtons = [];
    this.pauseButtons = [];
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((time) => this.loop(time));
  }

  bindInput() {
    window.addEventListener("keydown", (event) => {
      this.audio.ensure();
      const key = event.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) {
        event.preventEventDefault?.();
      }

      loadProgress() {
        try {
          const stored = Number.parseInt(localStorage.getItem(STORAGE_KEY), 10);
          return Number.isFinite(stored) ? Math.min(5, Math.max(1, stored)) : 1;
        } catch (error) {
          console.warn("Progress could not be loaded.", error);
          return 1;
        }
      }

      saveProgress() {
        try {
          localStorage.setItem(STORAGE_KEY, String(this.unlockedLevel));
        } catch (error) {
          console.warn("Progress could not be saved.", error);
        }
      }
      if (this.state === "menu") {
        if (key === "arrowleft" || key === "arrowup") {
          this.selectedLevel = Math.max(1, this.selectedLevel - 1);
        } else if (key === "arrowright" || key === "arrowdown") {
          this.selectedLevel = Math.min(this.unlockedLevel, this.selectedLevel + 1);
        } else if (key === "enter" || key === " ") {
          this.startLevel(this.selectedLevel);
        } else if (key === "i") {
          this.showInstructions = !this.showInstructions;
        } else if (key === "s") {
          this.showSettings = !this.showSettings;
        }
      } else if (this.state === "playing") {
        const directions = {
          arrowleft: [-1, 0],
          a: [-1, 0],
          arrowright: [1, 0],
          d: [1, 0],
          arrowup: [0, -1],
          w: [0, -1],
          arrowdown: [0, 1],
          s: [0, 1],
        };
        if (directions[key]) {
          event.preventDefault();
          this.movePlayer(...directions[key]);
        } else if (key === " " || key === "enter") {
          event.preventDefault();
          this.shiftSelectedSplitter();
        } else if (key === "i") {
          this.tutorialVisible = !this.tutorialVisible;
        } else if (key === "r") {
          this.restartLevel();
        } else if (key === "escape") {
          this.state = "paused";
        }
      } else if (this.state === "levelComplete") {
        if (key === "enter" || key === " ") {
          this.advanceLevel();
        }
      } else if (this.state === "gameOver") {
        if (key === "r" || key === "enter") {
          this.restartLevel();
        } else if (key === "escape") {
          this.state = "menu";
        }
      } else if (this.state === "victory") {
        if (key === "enter" || key === " ") {
          this.restartGame();
        } else if (key === "escape") {
          this.state = "menu";
        }
      } else if (this.state === "paused") {
        if (key === "escape" || key === "enter") {
          this.state = "playing";
        } else if (key === "r") {
          this.restartLevel();
        }
      }
    });

    this.canvas.addEventListener("pointermove", (event) => {
      const point = this.toGamePoint(event);
      this.pointer.x = point.x;
      this.pointer.y = point.y;
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      this.audio.ensure();
      const point = this.toGamePoint(event);
      this.pointer.x = point.x;
      this.pointer.y = point.y;
      this.pointer.down = true;
      if (this.state === "menu") {
        this.handleMenuPointer();
      } else if (this.state === "playing") {
        this.selectSplitter();
      } else if (this.state === "levelComplete") {
        this.handleLevelCompletePointer();
      } else if (this.state === "victory") {
        this.handleVictoryPointer();
      } else if (this.state === "paused") {
        this.handlePausePointer();
      }
    });
    window.addEventListener("pointerup", () => {
      this.pointer.down = false;
    });
  }

  toGamePoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = (event.clientX - rect.left) * (this.canvas.width / rect.width);
    const canvasY = (event.clientY - rect.top) * (this.canvas.height / rect.height);
    return {
      x: (canvasX - this.offsetX) / this.scale,
      y: (canvasY - this.offsetY) / this.scale,
    };
  }

  startLevel(level) {
    if (level <= this.unlockedLevel) {
      this.selectedLevel = level;
      this.setupNetwork(level);
      this.state = "playing";
      this.levelStartedAt = this.elapsed;
      this.cancellationHold = 0;
      this.tutorialVisible = level === 1;
      this.moves = 0;
      this.adjustments = 0;
      this.correctAdjustments = 0;
      this.player.x = 240;
      this.player.y = 520;
      this.player.targetX = 240;
      this.player.targetY = 520;
      this.audio.mallet();
    }
  }

  setupNetwork(level) {
    const splitterCount = LEVELS[level - 1].splitters;
    const pitches = [196, 220, 277, 330, 440];
    const initialPhases = [0, 2, 4, 6, 0];
    const solutionPhases = [0, 4, 0, 4, 0];
    const splitters = [];
    for (let index = 0; index < splitterCount; index += 1) {
      const x = 360 + index * (level >= 3 ? 132 : 150);
      const y = level >= 3
        ? 320 + (index % 3) * 72
        : index % 2 === 0 ? 324 : 450;
      splitters.push({
        id: index,
        x,
        y,
        phase: initialPhases[index],
        pitch: pitches[index],
        positions: [
          { x, y },
          { x: x + 50, y: y + 36 },
          { x: x - 45, y: y + 54 },
        ],
        positionIndex: 0,
      });
    }
    const nodes = level >= 4
      ? [
          { x: 250, y: 330, pitch: pitches[0], label: "A" },
          { x: 520, y: 520, pitch: pitches[1], label: "C" },
          { x: 800, y: 260, pitch: pitches[3], label: "D" },
          { x: 1030, y: 430, pitch: pitches[4], label: "B" },
        ]
      : level >= 3
      ? [
          { x: 250, y: 330, pitch: pitches[0], label: "A" },
          { x: 640, y: 510, pitch: pitches[2], label: "C" },
          { x: 1030, y: 330, pitch: pitches[4], label: "B" },
        ]
      : [
          { x: 270, y: 330, pitch: 220, label: "A" },
          { x: 1010, y: 430, pitch: 220, label: "B" },
        ];
    this.network = {
      nodes,
      splitters,
      targetPhase: 4,
      solutionPhases: solutionPhases.slice(0, splitterCount),
    };
    this.waveEngine = {
      amplitude: 1,
      frequency: 220,
      phase: 0,
      resultant: 1,
      cancelled: false,
      lastResult: "RIPPLE DETECTED",
    };
    this.selectedSplitter = splitters[0];
    this.calculateInterference();
    this.unstableTiles = [];
    this.dampeners = [];
    if (level >= 2) {
      const tilePositions = [
        { x: 480, y: 520, triggeredAt: null, collapsed: false },
        { x: 528, y: 520, triggeredAt: null, collapsed: false },
        { x: 576, y: 520, triggeredAt: null, collapsed: false },
      ];
      if (level >= 4) {
        tilePositions.push(
          { x: 624, y: 520, triggeredAt: null, collapsed: false },
          { x: 672, y: 520, triggeredAt: null, collapsed: false },
          { x: 720, y: 520, triggeredAt: null, collapsed: false },
          { x: 768, y: 520, triggeredAt: null, collapsed: false },
          { x: 816, y: 520, triggeredAt: null, collapsed: false },
        );
      }
      if (level >= 5) {
        tilePositions.push(
          { x: 864, y: 520, triggeredAt: null, collapsed: false },
          { x: 912, y: 520, triggeredAt: null, collapsed: false },
          { x: 960, y: 520, triggeredAt: null, collapsed: false },
          { x: 1008, y: 520, triggeredAt: null, collapsed: false },
        );
      }
      this.unstableTiles = tilePositions;
      const dampenerPatterns = [
        { x: 650, y: 274, w: 190, h: 112, period: 4.2, activeFor: 1.35, offset: 0.4 },
        { x: 650, y: 400, w: 190, h: 112, period: 4.2, activeFor: 1.35, offset: 2.5 },
      ];
      if (level >= 4) {
        dampenerPatterns.push(
          { x: 870, y: 330, w: 150, h: 98, period: 3.2, activeFor: 0.9, offset: 1.1 },
          { x: 410, y: 370, w: 150, h: 98, period: 5.1, activeFor: 1.45, offset: 2.4 },
        );
      }
      if (level >= 5) {
        dampenerPatterns.push(
          { x: 810, y: 250, w: 128, h: 88, period: 2.8, activeFor: 0.72, offset: 0.2 },
          { x: 310, y: 450, w: 128, h: 88, period: 3.7, activeFor: 1.1, offset: 1.8 },
        );
      }
      this.dampeners = dampenerPatterns;
    }
    this.movingObstacles = [];
    if (level >= 4) {
      this.movingObstacles = [
        { x: 720, y: 250, baseX: 720, baseY: 250, range: 110, speed: 1.25, axis: "x", radius: 18 },
        { x: 950, y: 470, baseX: 950, baseY: 470, range: 80, speed: 1.7, axis: "y", radius: 16 },
      ];
    }
    if (level >= 5) {
      this.movingObstacles.push(
        { x: 570, y: 310, baseX: 570, baseY: 310, range: 95, speed: 2.1, axis: "y", radius: 15 },
      );
    }
  }

  selectSplitter() {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const splitter of this.network.splitters) {
      const distance = Math.hypot(
        this.pointer.x - splitter.x,
        this.pointer.y - splitter.y,
      );
      if (distance < 42 && distance < nearestDistance) {
        nearest = splitter;
        nearestDistance = distance;
      }
    }
    if (nearest) {
      this.selectedSplitter = nearest;
    }
  }

  shiftSelectedSplitter() {
    if (!this.selectedSplitter) {
      return;
    }
    const splitter = this.selectedSplitter;
    splitter.positionIndex = (splitter.positionIndex + 1) % splitter.positions.length;
    const position = splitter.positions[splitter.positionIndex];
    splitter.x = position.x;
    splitter.y = position.y;
    splitter.phase = (splitter.phase + 2) % 8;
    this.audio.wave();
    this.adjustments += 1;
    if (
      splitter.phase === this.network.solutionPhases[splitter.id]
    ) {
      this.correctAdjustments += 1;
    }
    this.calculateInterference();
  }

  calculateInterference() {
    const phases = this.network.splitters.map((splitter) => splitter.phase);
    const samples = Array.from({ length: 32 }, (_, index) => {
      const angle = (index / 32) * Math.PI * 2;
      return phases.reduce((sum, phase, splitterIndex) => {
        const amplitude = 1 / phases.length;
        return sum + amplitude * Math.sin(angle + phase * (Math.PI / 4) + splitterIndex * 0.15);
      }, 0);
    });
    const resultant = samples.reduce((sum, value) => sum + Math.abs(value), 0) / samples.length;
    this.waveEngine.resultant = resultant;
    const wasCancelled = this.waveEngine.cancelled;
    this.waveEngine.cancelled = phases.every(
      (phase, index) => phase === this.network.solutionPhases[index],
    );
    if (this.waveEngine.cancelled) {
      this.waveEngine.resultant = 0;
    } else {
      this.waveEngine.resultant = resultant;
    }
    this.waveEngine.lastResult = this.waveEngine.cancelled
      ? "PERFECT CANCELLATION"
      : "INCORRECT ALIGNMENT";
    if (this.waveEngine.cancelled && !wasCancelled) {
      this.spawnCancellationParticles();
    }
  }

  completeLevel() {
    if (this.state !== "playing") {
      return;
    }
    this.unlockedLevel = Math.max(
      this.unlockedLevel,
      Math.min(5, this.selectedLevel + 1),
    );
    this.saveProgress();
    const level = LEVELS[this.selectedLevel - 1];
    const elapsed = this.elapsed - this.levelStartedAt;
    const moveLimit = level.moveLimit || 40;
    const moveBonus = Math.max(0, moveLimit - this.moves) * 25;
    const timeBonus = Math.max(0, 600 - Math.round(elapsed * 10));
    const baseScore = 1000 * this.selectedLevel;
    this.levelAccuracy = this.adjustments
      ? Math.round((this.correctAdjustments / this.adjustments) * 100)
      : 100;
    this.levelScore = baseScore + moveBonus + timeBonus;
    this.totalScore += this.levelScore;
    this.totalMoves += this.moves;
    this.totalTime += elapsed;
    this.levelsCompleted += 1;
    this.performanceRating =
      this.levelAccuracy >= 90 && this.moves <= moveLimit ? "S" :
      this.levelAccuracy >= 70 ? "A" :
      this.levelAccuracy >= 50 ? "B" : "C";
    this.state = "levelComplete";
    if (this.selectedLevel === 5) {
      this.audio.victory();
    } else {
      this.audio.success();
    }
  }

  restartLevel() {
    this.startLevel(this.selectedLevel);
  }

  advanceLevel() {
    if (this.selectedLevel < 5) {
      this.startLevel(this.selectedLevel + 1);
    } else {
      this.state = "victory";
    }
  }

  restartGame() {
    this.totalMoves = 0;
    this.totalTime = 0;
    this.totalScore = 0;
    this.levelsCompleted = 0;
    this.startLevel(1);
  }

  handleLevelCompletePointer() {
    for (const button of this.levelCompleteButtons) {
      if (this.pointInRect(this.pointer, button)) {
        if (button.action === "next") {
          this.advanceLevel();
        } else if (button.action === "menu") {
          this.state = "menu";
        }

        handleVictoryPointer() {
          for (const button of this.victoryButtons) {
            if (this.pointInRect(this.pointer, button)) {
              if (button.action === "playAgain") {
                this.restartGame();
              } else if (button.action === "menu") {
                this.state = "menu";
              }

              handlePausePointer() {
                for (const button of this.pauseButtons) {
                  if (this.pointInRect(this.pointer, button)) {
                    if (button.action === "resume") {
                      this.state = "playing";
                    } else if (button.action === "restart") {
                      this.restartLevel();
                    } else if (button.action === "menu") {
                      this.state = "menu";
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  handleMenuPointer() {
    if (this.showInstructions || this.showSettings) {
      if (this.pointInRect(this.pointer, { x: 1080, y: 70, w: 120, h: 46 })) {
        this.showInstructions = false;
        this.showSettings = false;
      }
      return;
    }

    for (const button of this.menuButtons) {
      if (this.pointInRect(this.pointer, button)) {
        if (button.action === "play") {
          this.startLevel(this.selectedLevel);
        } else if (button.action === "instructions") {
          this.showInstructions = true;
        } else if (button.action === "settings") {
          this.showSettings = true;
        } else if (button.action === "level") {
          this.selectedLevel = button.level;
        } else if (button.action === "mute") {
          this.muted = !this.muted;
          this.audio.setMuted(this.muted);
        }
      }
    }
  }

  pointInRect(point, rect) {
    return (
      point.x >= rect.x &&
      point.x <= rect.x + rect.w &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.h
    );
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.scale = Math.min(
      this.canvas.width / VIEW_WIDTH,
      this.canvas.height / VIEW_HEIGHT,
    );
    this.offsetX = (this.canvas.width - VIEW_WIDTH * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW_HEIGHT * this.scale) / 2;
  }

  loop(time) {
    const delta = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    this.elapsed += delta;
    this.update(delta);
    this.draw();
    requestAnimationFrame((nextTime) => this.loop(nextTime));
  }

  update(delta) {
    if (this.state === "boot" && this.elapsed > 0.5) {
      this.state = "menu";
    }
    if (this.state === "playing") {
      this.player.moveTime = Math.max(0, this.player.moveTime - delta);
      const easing = Math.min(1, delta * 11);
      this.player.x += (this.player.targetX - this.player.x) * easing;
      this.player.y += (this.player.targetY - this.player.y) * easing;
      this.waveEngine.phase += delta * 2.4;
      this.visualPulse = Math.max(0, this.visualPulse - delta * 1.8);
      this.updateParticles(delta);
      this.hazardFeedbackTimer = Math.max(0, this.hazardFeedbackTimer - delta);
      if (this.waveEngine.cancelled) {
        this.cancellationHold += delta;
        if (this.cancellationHold >= 1.25) {
          this.completeLevel();
        }
      } else {
        this.cancellationHold = 0;
      }
      this.updateHazards();
    }
  }

  updateHazards() {
    const now = this.elapsed;
    for (const tile of this.unstableTiles) {
      if (
        Math.abs(this.player.targetX - tile.x) < 24 &&
        Math.abs(this.player.targetY - tile.y) < 24 &&
        tile.triggeredAt === null
      ) {
        tile.triggeredAt = now;
      }
      if (tile.triggeredAt !== null && now - tile.triggeredAt >= 2) {
        if (!tile.collapsed) {
          this.audio.collapse();
        }
        tile.collapsed = true;
      }
      if (
        tile.triggeredAt !== null &&
        !tile.collapsed &&
        now - tile.triggeredAt > 0.45
      ) {
        this.hazardFeedback = "TILE COLLAPSING!";
        this.hazardFeedbackTimer = 0.35;
      }
      if (
        tile.collapsed &&
        Math.abs(this.player.x - tile.x) < 24 &&
        Math.abs(this.player.y - tile.y) < 24
      ) {
        this.triggerGameOver("The floor collapsed beneath the operator.");
      }
    }

    for (const dampener of this.dampeners) {
      const phase = (now + dampener.offset) % dampener.period;
      const active = phase < dampener.activeFor;
      dampener.active = active;
      dampener.remaining = active
        ? dampener.activeFor - phase
        : dampener.period - phase;
      if (active) {
        if (!dampener.warningPlayed) {
          this.audio.warning();
          dampener.warningPlayed = true;
        }
        this.hazardFeedback = "ACOUSTIC DAMPENER ACTIVE!";
        this.hazardFeedbackTimer = 0.2;
      } else if (dampener.remaining < 0.75) {
        this.hazardFeedback = "SAFE TIMING WINDOW!";
        this.hazardFeedbackTimer = 0.2;
      }
      if (!active) {
        dampener.warningPlayed = false;
      }
      if (
        active &&
        this.player.x >= dampener.x &&
        this.player.x <= dampener.x + dampener.w &&
        this.player.y >= dampener.y &&
        this.player.y <= dampener.y + dampener.h
      ) {
        this.triggerGameOver("An active acoustic dampener disrupted the operator.");
      }
    }

    for (const obstacle of this.movingObstacles) {
      const displacement = Math.sin(now * obstacle.speed) * obstacle.range;
      if (obstacle.axis === "x") {
        obstacle.x = obstacle.baseX + displacement;
      } else {
        obstacle.y = obstacle.baseY + displacement;
      }
      if (
        Math.hypot(this.player.x - obstacle.x, this.player.y - obstacle.y) <
        obstacle.radius + this.player.radius
      ) {
        this.triggerGameOver("A moving acoustic obstacle struck the operator.");
      }
    }
  }

  triggerGameOver(reason) {
    if (this.state !== "playing") {
      return;
    }
    this.totalScore = Math.max(0, this.totalScore - 150);
    this.gameOverReason = reason;
    this.state = "gameOver";
    this.audio.defeat();
  }

  spawnCancellationParticles() {
    const center = this.network.nodes[1];
    for (let index = 0; index < 42; index += 1) {
      const angle = (index / 42) * Math.PI * 2 + (index % 3) * 0.2;
      const speed = 45 + (index % 8) * 14;
      this.particles.push({
        x: center.x,
        y: center.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.7 + (index % 5) * 0.12,
        size: 2 + (index % 4),
        color: index % 3 === 0 ? "#f7c85e" : "#65efff",
      });
    }
    this.visualPulse = 1;
  }

  updateParticles(delta) {
    for (const particle of this.particles) {
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.vx *= 0.985;
      particle.vy *= 0.985;
      particle.life -= delta;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  movePlayer(dx, dy) {
    const step = 48;
    const nextX = this.player.targetX + dx * step;
    const nextY = this.player.targetY + dy * step;
    if (
      nextX < 180 ||
      nextX > 1100 ||
      nextY < 220 ||
      nextY > 560
    ) {
      return;
    }
    const blocked = this.unstableTiles.some(
      (tile) =>
        tile.collapsed &&
        Math.abs(nextX - tile.x) < 24 &&
        Math.abs(nextY - tile.y) < 24,
    );
    if (blocked) {
      return;
    }
    this.player.targetX = nextX;
    this.player.targetY = nextY;
    this.player.facing = dx || this.player.facing;
    this.player.moveTime = 0.18;
    this.moves += 1;
  }

  draw() {
    const context = this.ctx;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#050817";
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.setTransform(
      this.scale,
      0,
      0,
      this.scale,
      this.offsetX,
      this.offsetY,
    );

    const glow = context.createRadialGradient(
      VIEW_WIDTH / 2,
      VIEW_HEIGHT / 2,
      20,
      VIEW_WIDTH / 2,
      VIEW_HEIGHT / 2,
      520,
    );
    glow.addColorStop(0, "#142455");
    glow.addColorStop(0.55, "#091331");
    glow.addColorStop(1, "#050817");
    context.fillStyle = glow;
    context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    if (this.state === "menu") {
      this.drawMenu(context);
    } else if (this.state === "playing") {
      this.drawAmphitheater(context);
      this.drawNetwork(context);
      this.drawWaves(context);
      this.drawHazards(context);
      this.drawParticles(context);
      this.drawPlayer(context);
      this.drawLevelHud(context);
      if (this.tutorialVisible) {
        this.drawTutorial(context);
      }
    } else if (this.state === "levelComplete") {
      this.drawAmphitheater(context);
      this.drawNetwork(context);
      this.drawWaves(context);
      this.drawParticles(context);
      this.drawLevelComplete(context);
    } else if (this.state === "gameOver") {
      this.drawAmphitheater(context);
      this.drawHazards(context);
      this.drawGameOver(context);
    } else if (this.state === "victory") {
      this.drawVictory(context);
    } else if (this.state === "paused") {
      this.drawAmphitheater(context);
      this.drawNetwork(context);
      this.drawWaves(context);
      this.drawHazards(context);
      this.drawPlayer(context);
      this.drawPause(context);
    } else {
      this.drawBootScreen(context);
    }
  }

  drawAmphitheater(context) {
    const sky = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
    sky.addColorStop(0, "#071328");
    sky.addColorStop(0.55, "#0b1732");
    sky.addColorStop(1, "#050817");
    context.fillStyle = sky;
    context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    context.save();
    context.globalAlpha = 0.36;
    for (let index = 0; index < 44; index += 1) {
      const x = (index * 137 + 39) % VIEW_WIDTH;
      const y = (index * 73 + 22) % 410;
      const radius = 1 + (index % 3);
      context.fillStyle = index % 4 === 0 ? "#b36cff" : "#61eaff";
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }

    context.restore();

    context.strokeStyle = "rgba(93, 224, 255, .16)";
    context.lineWidth = 1;
    for (let x = 0; x <= VIEW_WIDTH; x += 80) {
      context.beginPath();
      context.moveTo(x, 180);
      context.lineTo(x, 630);
      context.stroke();
    }
    for (let y = 180; y <= 630; y += 90) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(VIEW_WIDTH, y);
      context.stroke();
    }

    this.drawMarimbaStructure(context, 54, 88, 1);
    this.drawMarimbaStructure(context, 1226, 88, -1);
    this.drawPlatform(context, 140, 188, 1000, 396);
    this.drawChannel(context, 275, 294, 730, 82);
    this.drawChannel(context, 275, 420, 730, 82);
    if (this.selectedLevel >= 3) {
      this.drawChannel(context, 330, 210, 620, 56);
      this.drawChannel(context, 330, 500, 620, 56);
    }

    context.fillStyle = "#9db2d8";
    context.font = "700 13px system-ui";
    context.textAlign = "left";
    context.fillText(`AMPLITUDE ARRAY // LEVEL ${this.selectedLevel}`, 178, 166);
    context.fillStyle = "#48ddea";
    context.fillRect(178, 174, 250, 2);
  }

  drawNetwork(context) {
      const network = this.network;
      context.save();
      context.lineWidth = 2;
      context.strokeStyle = "rgba(99, 239, 255, .48)";
      context.setLineDash([8, 10]);
      context.beginPath();
      context.moveTo(network.nodes[0].x, network.nodes[0].y);
      network.splitters.forEach((splitter) => {
        context.lineTo(splitter.x, splitter.y);
      });
      context.lineTo(network.nodes[1].x, network.nodes[1].y);
      context.stroke();
      context.setLineDash([]);

      network.nodes.forEach((node) => {
        context.fillStyle = "rgba(80, 226, 255, .16)";
        context.strokeStyle = "#65efff";
        context.shadowColor = "#65efff";
        context.shadowBlur = 22;
        context.beginPath();
        context.arc(node.x, node.y, 36, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.shadowBlur = 0;
        context.fillStyle = "#dffcff";
        context.font = "800 18px system-ui";
        context.textAlign = "center";
        context.fillText(node.label, node.x, node.y + 6);
        context.fillStyle = "#91a8c8";
        context.font = "600 10px system-ui";
        context.fillText(`${node.pitch} Hz`, node.x, node.y + 52);
      });

      network.splitters.forEach((splitter) => {
        const selected = splitter === this.selectedSplitter;
        context.fillStyle = selected ? "rgba(251, 195, 79, .24)" : "rgba(167, 95, 255, .18)";
        context.strokeStyle = selected ? "#f7c85e" : "#a873ff";
        context.shadowColor = context.strokeStyle;
        context.shadowBlur = selected ? 24 : 12;
        context.beginPath();
        context.arc(splitter.x, splitter.y, selected ? 27 : 22, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.shadowBlur = 0;
        context.fillStyle = "#f0f6ff";
        context.font = "700 11px system-ui";
        context.textAlign = "center";
        context.fillText(`P${splitter.phase}`, splitter.x, splitter.y + 4);
        context.fillStyle = "#9daac5";
        context.font = "600 9px system-ui";
        context.fillText(`${splitter.pitch.toFixed(0)} Hz`, splitter.x, splitter.y + 38);
      });
      context.restore();
    }

    drawLevelHud(context) {
      const level = LEVELS[this.selectedLevel - 1];
      context.fillStyle = "rgba(5, 10, 28, .86)";
      context.fillRect(0, 0, VIEW_WIDTH, 78);
      context.fillStyle = "#65efff";
      context.font = "800 18px system-ui";
      context.textAlign = "left";
      context.fillText(`LEVEL ${this.selectedLevel} // ${level.name}`, 42, 34);
      context.fillStyle = "#9aaac8";
      context.font = "600 12px system-ui";
      context.fillText(level.target, 42, 56);
      context.textAlign = "right";
      context.fillStyle = "#eaffff";
      context.font = "700 14px system-ui";
      context.fillText(`MOVES ${this.moves}`, 1238, 34);
      context.fillStyle = this.waveEngine.cancelled ? "#f7c85e" : "#65efff";
      context.fillText(
        this.waveEngine.cancelled ? "CANCELLED" : "ALIGN WAVES",
        1238,
        56,
      );
    }

    drawHazards(context) {
      for (const tile of this.unstableTiles) {
        const age = tile.triggeredAt === null ? 0 : this.elapsed - tile.triggeredAt;
        const progress = Math.min(1, age / 2);
        context.fillStyle = tile.collapsed
          ? "#03050c"
          : `rgba(198, 102, 73, ${0.22 + progress * 0.42})`;
        context.strokeStyle = tile.collapsed ? "#172038" : "#d88964";
        context.lineWidth = 2;
        context.beginPath();
        context.roundRect(tile.x - 22, tile.y - 22, 44, 44, 8);
        context.fill();
        context.stroke();
        if (!tile.collapsed && tile.triggeredAt !== null) {
          context.strokeStyle = "#ffc77a";
          context.lineWidth = 2;
          context.beginPath();
          context.moveTo(tile.x - 12, tile.y - 12);
          context.lineTo(tile.x + 3, tile.y - 3);
          context.lineTo(tile.x - 4, tile.y + 8);
          context.lineTo(tile.x + 14, tile.y + 14);
          context.stroke();
          context.fillStyle = "#ffd28d";
          context.font = "800 11px system-ui";
          context.textAlign = "center";
          context.fillText(`${Math.max(0, 2 - age).toFixed(1)}s`, tile.x, tile.y + 36);
        }
      }

      for (const dampener of this.dampeners) {
        const active = Boolean(dampener.active);
        context.fillStyle = active
          ? "rgba(240, 72, 163, .34)"
          : "rgba(104, 64, 170, .12)";
        context.strokeStyle = active ? "#ff4eaf" : "#6f55a7";
        context.lineWidth = active ? 3 : 1;
        context.shadowColor = active ? "#ff4eaf" : "transparent";
        context.shadowBlur = active ? 22 : 0;
        context.beginPath();
        context.roundRect(dampener.x, dampener.y, dampener.w, dampener.h, 16);
        context.fill();
        context.stroke();
        context.shadowBlur = 0;
        context.fillStyle = active ? "#ffb5df" : "#9a86bd";
        context.font = "800 11px system-ui";
        context.textAlign = "center";
        context.fillText(
          active ? "ACOUSTIC DAMPENER ACTIVE" : "SAFE TIMING WINDOW",
          dampener.x + dampener.w / 2,
          dampener.y + dampener.h / 2,
        );
      }

      if (this.hazardFeedbackTimer > 0) {
        context.fillStyle = "#ffd18a";
        context.font = "800 13px system-ui";
        context.textAlign = "center";
        context.fillText(this.hazardFeedback, 640, 106);
      }

      for (const obstacle of this.movingObstacles) {
        context.save();
        context.translate(obstacle.x, obstacle.y);
        context.rotate(this.elapsed * 2.4);
        context.fillStyle = "rgba(255, 93, 136, .25)";
        context.strokeStyle = "#ff5d88";
        context.shadowColor = "#ff5d88";
        context.shadowBlur = 18;
        context.beginPath();
        context.arc(0, 0, obstacle.radius, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.rotate(Math.PI / 4);
        context.strokeRect(
          -obstacle.radius * 0.65,
          -obstacle.radius * 0.65,
          obstacle.radius * 1.3,
          obstacle.radius * 1.3,
        );
        context.restore();
      }
    }

    drawGameOver(context) {
      context.fillStyle = "rgba(2, 5, 16, .88)";
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      this.drawPanel(context, 385, 220, 510, 276);
      context.fillStyle = "#ff5d88";
      context.font = "800 38px system-ui";
      context.textAlign = "center";
      context.fillText("GAME OVER", 640, 282);
      context.fillStyle = "#dcecff";
      context.font = "500 16px system-ui";
      context.fillText(this.gameOverReason, 640, 326);
      context.fillStyle = "#f7c85e";
      context.font = "700 15px system-ui";
      context.fillText("PRESS R OR ENTER TO RESTART", 640, 390);
      context.fillStyle = "#91a5c5";
      context.font = "600 12px system-ui";
      context.fillText("ESCAPE TO RETURN TO MENU", 640, 420);
    }

    drawPause(context) {
      this.pauseButtons = [];
      context.fillStyle = "rgba(2, 5, 16, .84)";
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      this.drawPanel(context, 410, 182, 460, 366);
      context.fillStyle = "#65efff";
      context.font = "800 34px system-ui";
      context.textAlign = "center";
      context.fillText("PAUSED", 640, 244);
      context.fillStyle = "#9aaac8";
      context.font = "500 14px system-ui";
      context.fillText("The acoustic array is holding.", 640, 278);

      const actions = [
        { label: "RESUME", action: "resume", y: 320, h: 54, fill: "#14b8d4" },
        { label: "RESTART LEVEL", action: "restart", y: 390, h: 46, fill: "#17284a" },
        { label: "MAIN MENU", action: "menu", y: 452, h: 46, fill: "#17284a" },
      ];
      actions.forEach((item) => {
        const button = { x: 475, y: item.y, w: 330, h: item.h, action: item.action };
        this.pauseButtons.push(button);
        this.drawButton(context, button, item.fill, "#4b6688");
        context.fillStyle = item.action === "resume" ? "#04101e" : "#dcecff";
        context.font = "800 15px system-ui";
        context.fillText(item.label, 640, item.y + item.h / 2 + 6);
      });
    }

    drawVictory(context) {
      this.victoryButtons = [];
      const aura = context.createRadialGradient(640, 320, 20, 640, 320, 430);
      aura.addColorStop(0, "rgba(247, 200, 94, .28)");
      aura.addColorStop(0.5, "rgba(54, 226, 240, .14)");
      aura.addColorStop(1, "#050817");
      context.fillStyle = aura;
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      this.drawPanel(context, 318, 136, 644, 474);
      context.fillStyle = "#f7c85e";
      context.font = "800 43px system-ui";
      context.textAlign = "center";
      context.fillText("MASTER RESONANCE", 640, 218);
      context.fillStyle = "#eaffff";
      context.font = "700 22px system-ui";
      context.fillText("CONGRATULATIONS!", 640, 264);
      context.fillStyle = "#9aaac8";
      context.font = "500 16px system-ui";
      context.fillText("The grand percussion amphitheater is stable.", 640, 302);
      context.fillStyle = "#65efff";
      context.font = "700 15px system-ui";
      context.fillText("LEVELS COMPLETED  //  5", 640, 358);
      context.fillText("TOTAL SCORE       //  " + this.totalScore, 640, 390);
      context.fillText("TOTAL MOVES       //  " + this.totalMoves, 640, 422);
      context.fillText("TOTAL TIME        //  " + this.totalTime.toFixed(1) + "s", 640, 454);
      context.fillText("PUZZLE ACCURACY   //  " + this.levelAccuracy + "%", 640, 486);

      const playAgain = { x: 445, y: 512, w: 390, h: 42, action: "playAgain" };
      const menu = { x: 445, y: 562, w: 390, h: 34, action: "menu" };
      this.victoryButtons.push(playAgain, menu);
      this.drawButton(context, playAgain, "#14b8d4", "#8ef7ff");
      context.fillStyle = "#04101e";
      context.font = "800 16px system-ui";
      context.fillText("PLAY AGAIN", 640, 539);
      context.fillStyle = "#91a5c5";
      context.font = "700 12px system-ui";
      context.fillText("RETURN TO MENU", 640, 584);
    }

    drawTutorial(context) {
      context.fillStyle = "rgba(3, 7, 20, .91)";
      context.fillRect(808, 96, 402, 174);
      context.strokeStyle = "#3d607d";
      context.strokeRect(808, 96, 402, 174);
      context.fillStyle = "#f7c85e";
      context.font = "800 15px system-ui";
      context.textAlign = "left";
      context.fillText("FIRST RESONANCE // TUTORIAL", 832, 126);
      context.fillStyle = "#dcecff";
      context.font = "500 13px system-ui";
      context.fillText("1. Click a glowing splitter.", 832, 158);
      context.fillText("2. Press Space/Enter to shift phase.", 832, 184);
      context.fillText("3. Oppose the two wave phases.", 832, 210);
      context.fillText("4. Hold cancellation to complete.", 832, 236);
      context.fillStyle = "#65efff";
      context.fillText("Press I to close", 832, 258);
    }

    drawLevelComplete(context) {
      this.levelCompleteButtons = [];
      context.fillStyle = "rgba(2, 5, 16, .82)";
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      this.drawPanel(context, 375, 210, 530, 300);
      context.fillStyle = "#f7c85e";
      context.font = "800 34px system-ui";
      context.textAlign = "center";
      context.fillText("LEVEL COMPLETED!", 640, 272);
      context.fillStyle = "#dcecff";
      context.font = "500 16px system-ui";
      context.fillText(`${LEVELS[this.selectedLevel - 1].name} stabilized`, 640, 314);
      context.fillText(`${this.moves} moves // ${this.levelAccuracy}% accuracy`, 640, 344);
      context.fillStyle = "#f7c85e";
      context.font = "700 14px system-ui";
      context.fillText(`+${this.levelScore} POINTS // RATING ${this.performanceRating}`, 640, 370);

      const next = {
        x: 458,
        y: 392,
        w: 364,
        h: 58,
        action: "next",
      };
      const menu = { x: 458, y: 462, w: 364, h: 34, action: "menu" };
      this.levelCompleteButtons.push(next, menu);
      this.drawButton(context, next, "#14b8d4", "#8ef7ff");
      context.fillStyle = "#04101e";
      context.font = "800 16px system-ui";
      context.fillText(this.selectedLevel < 5 ? "NEXT LEVEL" : "VIEW VICTORY", 640, 428);
      context.fillStyle = "#91a5c5";
      context.font = "700 12px system-ui";
      context.fillText("RETURN TO MENU", 640, 484);
    }

    drawWaves(context) {
      const network = this.network;
      const engine = this.waveEngine;
      const points = [network.nodes[0], ...network.splitters, network.nodes[1]];
      context.save();
      context.lineCap = "round";
      for (let segment = 0; segment < points.length - 1; segment += 1) {
        const from = points[segment];
        const to = points[segment + 1];
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy);
        const ux = dx / length;
        const uy = dy / length;
        const color = engine.cancelled ? "#f7c85e" : "#3ceafa";
        context.strokeStyle = color;
        context.shadowColor = color;
        context.shadowBlur = engine.cancelled ? 24 : 12;
        context.lineWidth = 2 + engine.resultant * 5;
        context.beginPath();
        for (let distance = 0; distance <= length; distance += 4) {
          const wave = Math.sin(distance * 0.12 - engine.phase * 5);
          const x = from.x + ux * distance - uy * wave * 9;
          const y = from.y + uy * distance + ux * wave * 9;
          if (distance === 0) {
            context.moveTo(x, y);
          } else {
            context.lineTo(x, y);
          }
        }
        context.stroke();
        context.shadowBlur = 0;
        context.fillStyle = color;
        for (let distance = 18; distance < length; distance += 64) {
          const pulse = (distance + engine.phase * 38) % 64;
          const x = from.x + ux * (distance + pulse * 0.15);
          const y = from.y + uy * (distance + pulse * 0.15);
          context.beginPath();
          context.arc(x, y, 2.5, 0, Math.PI * 2);
          context.fill();
        }
      }

      context.fillStyle = engine.cancelled ? "#f7c85e" : "#79efff";
      context.font = "800 15px system-ui";
      context.textAlign = "left";
      context.fillText(engine.lastResult, 178, 662);
      context.fillStyle = "#9aaac8";
      context.font = "600 12px system-ui";
      context.fillText(`RESULTANT ${engine.resultant.toFixed(3)} | ${engine.frequency} Hz`, 178, 684);
      context.restore();
    }

    drawParticles(context) {
      context.save();
      for (const particle of this.particles) {
        context.globalAlpha = Math.min(1, particle.life * 2);
        context.fillStyle = particle.color;
        context.shadowColor = particle.color;
        context.shadowBlur = 12;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
      }
      if (this.visualPulse > 0) {
        context.globalAlpha = this.visualPulse * 0.35;
        context.strokeStyle = "#f7c85e";
        context.lineWidth = 3;
        context.beginPath();
        context.arc(
          this.network.nodes[1].x,
          this.network.nodes[1].y,
          40 + (1 - this.visualPulse) * 120,
          0,
          Math.PI * 2,
        );
        context.stroke();
      }
      context.restore();
    }

    drawPlayer(context) {
      const player = this.player;
      const bob = player.moveTime > 0 ? Math.sin(this.elapsed * 40) * 3 : 0;
      context.save();
      context.translate(player.x, player.y + bob);
      context.shadowColor = "#f7c85e";
      context.shadowBlur = 18;
      context.fillStyle = "#f3c665";
      context.beginPath();
      context.arc(0, -10, player.radius * 0.62, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = "#dcecff";
      context.beginPath();
      context.roundRect(-13, 0, 26, 30, 8);
      context.fill();
      context.fillStyle = "#2a83a3";
      context.fillRect(-9, 5, 18, 7);
      context.strokeStyle = "#f7c85e";
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(player.facing > 0 ? 11 : -11, 8);
      context.lineTo(player.facing > 0 ? 29 : -29, -8);
      context.stroke();
      context.restore();
    }

  drawMarimbaStructure(context, x, y, direction) {
    context.save();
    context.translate(x, y);
    context.scale(direction, 1);
    const colors = ["#e0a853", "#c8883d", "#f2c45f", "#b36f35", "#db9849"];
    colors.forEach((color, index) => {
      context.fillStyle = color;
      context.shadowColor = "#f8bd54";
      context.shadowBlur = 10;
      context.beginPath();
      context.roundRect(0, index * 38, 76 - index * 8, 25, 8);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = "rgba(255,255,255,.22)";
      context.fillRect(8, index * 38 + 4, 42, 3);
    });
    context.restore();
  }

  drawPlatform(context, x, y, width, height) {
    const platform = context.createLinearGradient(x, y, x, y + height);
    platform.addColorStop(0, "#14213e");
    platform.addColorStop(1, "#080f24");
    context.fillStyle = platform;
    context.strokeStyle = "#31476d";
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, width, height, 24);
    context.fill();
    context.stroke();

    context.strokeStyle = "rgba(102, 238, 255, .13)";
    for (let tileX = x + 56; tileX < x + width; tileX += 56) {
      context.beginPath();
      context.moveTo(tileX, y);
      context.lineTo(tileX, y + height);
      context.stroke();
    }
    for (let tileY = y + 56; tileY < y + height; tileY += 56) {
      context.beginPath();
      context.moveTo(x, tileY);
      context.lineTo(x + width, tileY);
      context.stroke();
    }
  }

  drawChannel(context, x, y, width, height) {
    context.save();
    context.shadowColor = "#2bf4ff";
    context.shadowBlur = 18;
    context.fillStyle = "rgba(26, 187, 211, .15)";
    context.strokeStyle = "#42e7f4";
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, width, height, height / 2);
    context.fill();
    context.stroke();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(133, 248, 255, .55)";
    context.setLineDash([12, 18]);
    context.beginPath();
    context.moveTo(x + 24, y + height / 2);
    context.lineTo(x + width - 24, y + height / 2);
    context.stroke();
    context.restore();
  }

  drawBootScreen(context) {
    context.fillStyle = "#eaffff";
    context.font = "700 44px system-ui";
    context.textAlign = "center";
    context.fillText("MARIMBA INTERFEROMETER", VIEW_WIDTH / 2, 310);
    context.fillStyle = "#55e6ff";
    context.font = "500 18px system-ui";
    context.fillText("INITIALIZING ACOUSTIC ARRAY...", VIEW_WIDTH / 2, 356);
  }

  drawMenu(context) {
    this.menuButtons = [];
    context.textAlign = "center";
    context.fillStyle = "#eaffff";
    context.font = "800 58px system-ui";
    context.fillText("MARIMBA", VIEW_WIDTH / 2, 114);
    context.fillStyle = "#65efff";
    context.font = "700 34px system-ui";
    context.fillText("INTERFEROMETER", VIEW_WIDTH / 2, 154);
    context.fillStyle = "#9aa9c9";
    context.font = "500 16px system-ui";
    context.fillText("Tune the waves. Stabilize the amphitheater.", VIEW_WIDTH / 2, 190);

    this.drawPanel(context, 175, 234, 930, 300);
    context.fillStyle = "#a9b6d6";
    context.font = "700 13px system-ui";
    context.fillText("SELECT RESONANCE", 640, 270);
    context.fillStyle = "#f7c85e";
    context.font = "600 11px system-ui";
    context.textAlign = "right";
    context.fillText(`PROGRESS ${this.unlockedLevel}/5`, 1088, 270);
    context.textAlign = "center";

    const names = ["FIRST RESONANCE", "CRUMBLING RHYTHM", "HARMONIC NETWORK", "OFF-BEAT CHAOS", "MASTER RESONANCE"];
    for (let level = 1; level <= 5; level += 1) {
      const x = 210 + (level - 1) * 178;
      const unlocked = level <= this.unlockedLevel;
      const selected = level === this.selectedLevel;
      const rect = { x, y: 292, w: 158, h: 104, action: "level", level };
      this.menuButtons.push(rect);
      this.drawButton(context, rect, selected ? "#163f66" : "#0d1734", selected ? "#65efff" : "#334262");
      context.fillStyle = unlocked ? "#eaffff" : "#59627a";
      context.font = "800 25px system-ui";
      context.fillText(String(level).padStart(2, "0"), x + 79, 338);
      context.font = "600 11px system-ui";
      context.fillText(unlocked ? names[level - 1] : "LOCKED", x + 79, 365);
    }

    const play = { x: 455, y: 426, w: 370, h: 62, action: "play" };
    this.menuButtons.push(play);
    this.drawButton(context, play, "#14b8d4", "#8ef7ff");
    context.fillStyle = "#04101e";
    context.font = "800 18px system-ui";
    context.fillText("BEGIN RESONANCE", 640, 464);

    const instruction = { x: 218, y: 574, w: 240, h: 54, action: "instructions" };
    const settings = { x: 520, y: 574, w: 240, h: 54, action: "settings" };
    const mute = { x: 822, y: 574, w: 240, h: 54, action: "mute" };
    this.menuButtons.push(instruction, settings, mute);
    this.drawButton(context, instruction, "#0d1734", "#334262");
    this.drawButton(context, settings, "#0d1734", "#334262");
    this.drawButton(context, mute, "#0d1734", "#334262");
    context.fillStyle = "#dcecff";
    context.font = "700 14px system-ui";
    context.fillText("HOW TO PLAY", 338, 607);
    context.fillText("SETTINGS", 640, 607);
    context.fillText(this.muted ? "SOUND: OFF" : "SOUND: ON", 942, 607);

    if (this.showInstructions) {
      this.drawOverlay(context, "HOW TO PLAY", [
        "Move with WASD or arrow keys.",
        "Click a splitter, then use Space/Enter to shift it.",
        "Align opposite wave phases to cancel destructive ripples.",
        "Avoid active dampeners and collapsing floor tiles.",
        "Press R to restart or Escape to pause.",
      ]);
    } else if (this.showSettings) {
      this.drawOverlay(context, "SETTINGS", [
        `Sound: ${this.muted ? "OFF" : "ON"}`,
        "Canvas resolution: adaptive",
        "Controls: keyboard and mouse",
        "Progress: saved locally",
      ]);
    }
  }

  drawPanel(context, x, y, width, height) {
    context.fillStyle = "rgba(7, 14, 35, .88)";
    context.strokeStyle = "#263858";
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, width, height, 18);
    context.fill();
    context.stroke();
  }

  drawButton(context, rect, fill, stroke) {
    context.fillStyle = fill;
    context.strokeStyle = stroke;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    context.fill();
    context.stroke();
  }

  drawOverlay(context, title, lines) {
    context.fillStyle = "rgba(2, 5, 16, .92)";
    context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.drawPanel(context, 310, 170, 660, 390);
    context.fillStyle = "#65efff";
    context.font = "800 28px system-ui";
    context.textAlign = "center";
    context.fillText(title, 640, 220);
    context.fillStyle = "#dcecff";
    context.font = "500 17px system-ui";
    lines.forEach((line, index) => {
      context.fillText(line, 640, 278 + index * 44);
    });
    context.fillStyle = "#f7ca61";
    context.font = "700 14px system-ui";
    context.fillText("CLICK CLOSE OR PRESS I/S", 640, 508);
  }
}

new MarimbaInterferometer();
