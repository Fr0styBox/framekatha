# Contributing to framekatha

Thanks for helping make deterministic WebGL video boring and reliable.

## Setup

```bash
git clone https://github.com/nikhilpilania/framekatha.git
cd framekatha
npm install        # puppeteer + three (for the demo)
npm test           # node:test suite, no browser or ffmpeg needed
npm run demo       # renders examples/demo.mp4 (needs ffmpeg on PATH)
```

Requirements: Node ≥ 18, ffmpeg.

## Ground rules

- **Determinism is the product.** Anything that introduces wall-clock time, unseeded randomness, or machine-dependent output into the frame loop needs a very good reason and a test.
- **Keep dependencies minimal.** The caption/timing/ffmpeg-args modules are dependency-free on purpose; please keep them that way.
- **Pure functions where possible.** `parseArgs`, `buildEncodeArgs`, and the caption builders are pure and unit-tested — follow that pattern for new logic.
- **Scenes in examples must be asset-free** (procedural only) so the repo stays small and licence-clean.

## Pull requests

1. Open an issue first for anything larger than a bug fix, so we can agree on the shape.
2. Add or update tests (`node --test`) for behaviour changes.
3. Keep the diff focused; one change per PR.
4. Describe what you tested, including a demo render if you touched the render path.

## Reporting bugs

Include: your scene's seek/ready setup (a minimal repro page is gold), the exact CLI command, Node/ffmpeg versions, and the full error output. Jitter/determinism bugs: please attach the frame numbers where output differs between two runs.
