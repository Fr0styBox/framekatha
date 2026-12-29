# seekreel

**Deterministic, frame-by-frame rendering of Three.js / WebGL / canvas scenes to vertical MP4 — seek to each frame instead of recording in realtime.**

![Demo poster frame](docs/poster.png)

`examples/demo.mp4` in this repo was rendered with seekreel itself (540×960 proof render; the default output is 1080×1920).

## The problem

The usual way to turn a WebGL scene into a video is realtime capture: `MediaRecorder`, OBS, a screen recording. That ties your video to your machine's frame rate. On a busy CPU you get jitter, dropped frames, uneven motion, and audio that drifts out of sync with the picture — and every take is different, so you can't diff, cache, or reproduce a render.

This bites hardest for short-form vertical video (Reels / Shorts / TikTok), where the whole format is precise cuts, word-timed captions, and voiceover sync.

## The fix: seek, don't record

Make your scene a pure function of time:

```js
window.__ready = true;            // set once assets are loaded
window.__seek = (t) => { /* draw the scene at exactly t seconds, synchronously */ };
```

seekreel then drives headless Chromium (Puppeteer) frame by frame: for frame `N` it calls `__seek(N / fps)` and screenshots the result, then encodes with ffmpeg. A slow frame only makes the render take longer — it can never make the video jitter or drop. Same input, same frames, every run, on any machine (software WebGL via SwiftShader, so no GPU required).

On top of the frame loop, seekreel handles the parts of a reel pipeline that are tedious to re-wire every time:

- **Word-timed captions** burned in from segment timings (ASS with active-word highlighting, the style short-form platforms expect), or exported as `.ass` / `.srt`.
- **Voice + music muxing** with per-track volume and EBU R128 loudness normalisation (−14 LUFS, what the platforms target).
- **Supersampling**: render at 720×1280 CSS with `--scale 1.5` for clean 1080×1920 output with cheap antialiasing.
- Platform-ready output: H.264/AAC MP4, `yuv420p`, faststart.

## Install

Requirements: Node ≥ 18 and `ffmpeg` on your PATH.

```bash
npm install seekreel        # library + CLI
# or run without installing:
npx seekreel --help
```

## Quickstart

Clone this repo and render the bundled procedural demo scene (no external assets):

```bash
git clone https://github.com/nikhilpilania/seekreel.git
cd seekreel
npm install
npm run demo   # -> examples/demo.mp4 (540x960, 6s, captions burned in)
```

Render your own scene at full vertical size:

```bash
npx seekreel scene.html -o reel.mp4 --duration 40 \
  --width 1080 --height 1920 --fps 30 \
  --captions segments.json \
  --audio voice.wav --music bed.wav --music-volume 0.35
```

## Writing a scene

Any page works — Three.js, plain canvas 2D, SVG, DOM animation — as long as it honours the contract:

1. `window.__ready = true` once everything is loaded (`window.__render` is accepted as an alias for `__seek`).
2. `window.__seek(t)` draws the frame for time `t` **synchronously** — no `requestAnimationFrame`, no `Date.now()`, no unseeded `Math.random()`. If it's a pure function of `t`, the render is deterministic.

```html
<script type="module">
import * as THREE from 'three';
// ... build scene ...
window.__seek = (t) => {
  hero.rotation.y = t * 0.8;
  camera.position.x = Math.sin(t * 0.35) * 1.6;
  renderer.render(scene, camera);
};
window.__seek(0);
window.__ready = true;
</script>
```

See [`examples/demo.html`](examples/demo.html) for a complete scene.

## Captions

Caption segments are plain JSON — the shape you get out of a TTS or Whisper timing pass:

```json
[
  { "start": 0.15, "end": 3.69, "text": "This scene was never recorded live" },
  { "start": 3.92, "end": 7.58, "words": [
      { "word": "Every", "start": 3.92, "end": 4.40 },
      { "word": "frame", "start": 4.40, "end": 4.95 }
  ] }
]
```

With `--captions segments.json`, words are grouped into short phrases (max 3 by default, no one-word orphan tails) and the active word is highlighted. If a segment has no per-word timings, they're distributed across the segment weighted by word length.

You can also generate subtitle files without rendering:

```bash
npx seekreel captions segments.json -o captions.ass
npx seekreel captions segments.json -o captions.srt
```

## Library API

```js
import { renderReel, segmentsToAss, segmentsToSrt } from 'seekreel';

await renderReel({
  input: 'scene.html',          // file path or URL
  output: 'reel.mp4',
  duration: 40,                 // seconds
  width: 1080, height: 1920, fps: 30,
  scale: 1.5,                   // optional supersampling
  captions: segments,           // optional, burned in
  audio: [                      // optional, voice first
    { path: 'voice.wav', volume: 1.2 },
    { path: 'bed.wav', volume: 0.35 },
  ],
  onProgress: ({ frame, total }) => console.log(frame, '/', total),
});
```

`segmentsToAss(segments, options)` and `segmentsToSrt(segments, options)` are also exported on their own (`seekreel/captions`) if you only need the subtitle generation — they have no dependencies.

## CLI reference

```
seekreel <scene.html|url> -o <out.mp4> --duration <seconds> [options]
seekreel captions <segments.json> -o <out.ass|out.srt> [options]
```

Run `seekreel --help` for all flags (`--width/--height/--fps/--scale`, `--captions`, `--audio/--music` + volumes, `--no-loudnorm`, `--crf/--preset`, `--frames-dir`, …).

## How it compares

- **Realtime capture (MediaRecorder / OBS):** fast, but frame timing depends on machine load; jitter and A/V drift are baked in.
- **Remotion:** excellent for React-based video, but it's a React framework with its own licensing for larger teams; seekreel is a small tool for scenes you already have as a web page (Three.js, canvas, anything).
- **ffmpeg alone:** great at encoding, but it can't run your scene. seekreel is the deterministic frame source in front of it.

## Roadmap

- [ ] Motion blur via sub-frame averaging (capture N sub-frames per output frame)
- [ ] Parallel frame rendering across browser pages
- [ ] Transparent-background output (WebM/ProRes with alpha)
- [ ] Caption style presets + per-word karaoke `\k` timing mode
- [ ] Watch mode: re-render only changed frame ranges
- [ ] Examples: canvas 2D, GSAP timeline, data-viz scene

## Contributing

Issues and PRs are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Good first issues:

- Add a canvas-2D example scene under `examples/`
- Caption preset: bottom-third-safe margins for TikTok vs Reels UI
- `--format webm` output option
- Windows path handling tests for the ffmpeg filter escaping
- A `--dry-run` flag that prints the ffmpeg command without rendering

## License

MIT © Nikhil Pilania. Built from a production short-form video pipeline; extracted and generalised so anyone making WebGL reels can skip the jitter.
