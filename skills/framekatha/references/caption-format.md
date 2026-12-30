# Caption format reference

Segments are plain JSON — the shape a TTS or Whisper timing pass emits:

```json
[
  { "start": 0.15, "end": 3.69, "text": "This scene was never recorded live" },
  { "start": 3.92, "end": 7.58, "words": [
      { "word": "Every", "start": 3.92, "end": 4.40 },
      { "word": "frame", "start": 4.40, "end": 4.95 }
  ] }
]
```

- `start`/`end` in seconds, `end > start`, segments in spoken order.
- With `words`, timings are used as-is. Without, word timings are
  distributed across the segment weighted by **display width**
  (grapheme-aware: Devanagari conjuncts and vowel signs count as one
  unit, wider than Latin letters).
- Words chunk into phrases of ≤3 (no one-word orphan tails; phrases
  shrink further if they would overflow the caption line — long
  Devanagari words trigger this sooner).
- ASS output emits one event per word with the active word highlighted
  amber; SRT emits one cue per phrase.

## Hinglish guidance

- Hindi in Devanagari, technical terms/numbers in Latin:
  `"180 degree पर hull फटता है"` — not `"ek sau assi degree par…"`.
- Keep each segment one breath (≤ ~7 words, ≤ ~2.5s).
- If any segment contains Devanagari, framekatha selects
  **Noto Sans Devanagari** automatically (it also covers Latin). The
  font must exist on the render machine: Debian/Ubuntu
  `sudo apt install fonts-noto-core`, macOS ships Devanagari fonts,
  Windows: Nirmala UI. Override with `fontName` / `--font` if needed.
  Missing font = tofu boxes (□□□) burned into the video; QC poster
  frames catch this.
- ZWJ/ZWNJ and combining marks are preserved and width-counted as zero,
  so conjuncts like क्ष / त्र render and time correctly.

## Generating without rendering

```bash
framekatha captions segments.json -o captions.ass
framekatha captions segments.json -o captions.srt
```

Or MCP `make_captions`. The caption module is dependency-free and
importable alone: `import { segmentsToAss } from 'framekatha/captions'`.
