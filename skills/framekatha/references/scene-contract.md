# Scene contract reference

A framekatha scene is any HTML page that honours:

```js
window.__ready = true;            // set once assets are loaded
window.__seek = (t) => { ... };   // draw exactly time t (seconds), synchronously
// window.__render is accepted as an alias for __seek.
```

framekatha loads the page in headless Chromium (software WebGL/SwiftShader,
so rasterisation is identical with or without a GPU), waits for
`__ready`, then for each frame `N` calls `__seek(N / fps)` and
screenshots. Frames are JPEGs named by absolute index (`f_00042.jpg`),
which is what makes parallel workers and cross-machine sharding merge
trivially.

## Patterns

### Phases / beats

```js
const PHASES = [
  [0.0, 'HOOK TEXT'],
  [2.0, 'SECOND BEAT'],
  [4.0, 'PAYOFF'],
];
const phase = [...PHASES].reverse().find(([s]) => t >= s);
```

### Easing helpers (copy these)

```js
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => 1 - Math.pow(1 - clamp01(x), 3);                    // easeOutCubic
const easeBack = (x) => { const c = clamp01(x);                          // pop-in
  return 1 + 2.6 * Math.pow(c - 1, 3) + 1.6 * Math.pow(c - 1, 2); };
const lerp = (a, b, x) => a + (b - a) * x;
// animate a value between t0..t1:  lerp(from, to, ease((t - t0) / (t1 - t0)))
```

### Seeded particles (deterministic "random")

```js
for (let i = 0; i < 42; i += 1) {
  const x = ((i * 263) % 1080) * U;              // hash by index
  const y = (((i * 397) % 1920) - t * 20) % 1920 * U;
}
```

Never `Math.random()` in the draw path — frame N must look identical on
every run and on every worker.

### Counters

```js
const shown = Math.round(target * ease((t - start) / dur));
```

### Canvas 2D scenes

Design in 1080×1920 units, scale with `U = innerWidth / 1080`, redraw the
whole frame each `__seek` (no retained state). All three bundled
templates (`examples/templates/`) are canvas scenes — read them.

### Three.js scenes

```js
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(1); // framekatha controls size via viewport + --scale
window.__seek = (t) => {
  hero.rotation.y = t * 0.8;
  camera.position.x = Math.sin(t * 0.35) * 1.6;
  renderer.render(scene, camera);
};
window.__seek(0);
window.__ready = true;
```

Use `--scale 1.5` with a 720×1280 viewport for supersampled 1080×1920.
Local ES modules/assets work: framekatha launches Chromium with
`--allow-file-access-from-files`.

## Layout safe zones (1080×1920)

- Top 180px: platform title/search UI — keep clear.
- Bottom 400px: caption area + platform buttons/description. Burned
  captions sit here by default (`marginV` 400); don't put scene text
  under them.
- Right 140px bottom half: like/comment/share rail on some platforms.
