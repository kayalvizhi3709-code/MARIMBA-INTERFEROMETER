"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
  throw new Error("Canvas 2D is unavailable.");
}

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;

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
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((time) => this.loop(time));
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

    context.fillStyle = "#eaffff";
    context.font = "700 44px system-ui";
    context.textAlign = "center";
    context.fillText("MARIMBA INTERFEROMETER", VIEW_WIDTH / 2, 310);
    context.fillStyle = "#55e6ff";
    context.font = "500 18px system-ui";
    context.fillText("CANVAS SYSTEM READY", VIEW_WIDTH / 2, 356);
  }
}

new MarimbaInterferometer();
