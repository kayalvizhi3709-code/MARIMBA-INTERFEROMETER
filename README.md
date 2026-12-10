# Marimba Interferometer

A complete browser-based 2D puzzle game built with HTML5 Canvas, CSS, JavaScript, LocalStorage, and the Web Audio API.

## Gameplay

Tune opposing wave phases to cancel destructive ripples across five increasingly difficult percussion amphitheaters. Navigate unstable floor tiles and off-beat acoustic dampeners while managing your move count and completion time.

1. **First Resonance** - Learn two-node interference and splitter shifting.
2. **Crumbling Rhythm** - Cross timed collapsing tiles and active dampeners.
3. **Harmonic Network** - Synchronize three pitches across multiple channels.
4. **Off-Beat Chaos** - Survive changing cycles, larger hazards, and moving obstacles.
5. **Master Resonance** - Combine every mechanic in the final array.

## Controls

| Action | Control |
| --- | --- |
| Move | WASD or arrow keys |
| Select splitter | Mouse click |
| Shift splitter phase | Space or Enter |
| Toggle tutorial | I |
| Restart level | R |
| Pause or resume | Escape |
| Toggle sound | Menu sound button |

## Run locally

Open `index.html` in a modern browser. No build step, package installation, or external assets are required.

For local development with a static server:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deployment

The project can be deployed directly to GitHub Pages by publishing the repository root. The game has no backend and uses only browser APIs.

## Persistence

Unlocked levels are saved to LocalStorage under `marimba-interferometer-progress`.

## Technical notes

- Interference uses deterministic phase samples and exact configured solution phases.
- Unstable tiles use the game clock and collapse after exactly two seconds.
- Dampener cycles use per-level periods, active durations, and offsets.
- Audio is synthesized at runtime with the Web Audio API.
