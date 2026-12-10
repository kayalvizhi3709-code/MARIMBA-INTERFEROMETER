"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
  throw new Error("Canvas 2D is unavailable.");
}
