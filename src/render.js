/**
 * Deterministic headless rendering.
 *
 * Your scene exposes two globals:
 *
 *   window.__ready = true;          // set once assets are loaded
 *   window.__seek = (t) => { ... }  // draw the scene at exactly time t (seconds)
 *
 * (`window.__render` is accepted as an alias for __seek.)
 *
 * seekreel then, for every frame N, calls __seek(N / fps) and takes a
 * screenshot. Because the scene is a pure function of t, a slow frame
 * just makes the render take longer — it can never make the video
 * jitter, drop frames, or drift out of sync with the voiceover, which
 * is exactly what realtime screen capture (MediaRecorder, OBS, etc.)
 * does on a busy machine. The same input always produces the same
 * frames, so renders are reproducible and diffable.
 */
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { frameCount, frameTime } from './time.js';
import { segmentsToAss } from './captions.js';
import { buildEncodeArgs, runFfmpeg } from './ffmpeg.js';

function toUrl(input) {
  if (/^(https?|file):\/\//.test(input)) return input;
  return pathToFileURL(path.resolve(input)).href;
}

/**
 * Render a scene to MP4.
 *
 * @param {object} opts
 * @param {string} opts.input HTML file path or URL of the scene
 * @param {string} opts.output MP4 output path
 * @param {number} [opts.width=1080]
 * @param {number} [opts.height=1920]
 * @param {number} [opts.fps=30]
 * @param {number} opts.duration seconds
 * @param {number} [opts.scale=1] deviceScaleFactor; render at e.g. 720x1280 CSS
 *   with scale 1.5 for supersampled 1080x1920 output (cheap antialiasing)
 * @param {string} [opts.seekFunction] global name; default auto-detects __seek/__render
 * @param {number} [opts.readyTimeoutMs=60000] wait for window.__ready (0 = don't wait)
 * @param {Array} [opts.captions] caption segments (see captions.js) to burn in
 * @param {object} [opts.captionOptions] passed to segmentsToAss
 * @param {Array<{path:string, volume?:number}>} [opts.audio] voice/music tracks
 * @param {boolean} [opts.loudnorm=true]
 * @param {number} [opts.crf=17]
 * @param {string} [opts.preset='medium']
 * @param {string} [opts.framesDir] keep frames here instead of a temp dir
 * @param {boolean} [opts.keepFrames=false]
 * @param {(info:{frame:number,total:number,t:number})=>void} [opts.onProgress]
 * @param {string} [opts.executablePath] Chromium path (default: PUPPETEER_EXECUTABLE_PATH or bundled)
 * @returns {Promise<{output:string, frames:number, framesDir:string|null}>}
 */
export async function renderReel(opts) {
  const {
    input, output, duration,
    width = 1080, height = 1920, fps = 30, scale = 1,
    seekFunction, readyTimeoutMs = 60000,
    captions, captionOptions, audio = [], loudnorm = true,
    crf = 17, preset = 'medium',
    framesDir: givenFramesDir, keepFrames = false,
    onProgress, executablePath = process.env.PUPPETEER_EXECUTABLE_PATH,
  } = opts ?? {};
  if (!input) throw new TypeError('renderReel: input (scene HTML path or URL) is required');
  if (!output) throw new TypeError('renderReel: output (MP4 path) is required');
  const total = frameCount(duration, fps); // also validates duration/fps
  if (!(width > 0 && height > 0)) throw new RangeError(`width/height must be > 0, got ${width}x${height}`);
  if (!(scale > 0)) throw new RangeError(`scale must be > 0, got ${scale}`);

  const { default: puppeteer } = await import('puppeteer');
  const framesDir = givenFramesDir
    ? path.resolve(givenFramesDir)
    : await mkdtemp(path.join(tmpdir(), 'seekreel-frames-'));
  await mkdir(framesDir, { recursive: true });
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      // Talk over a pipe instead of opening a local debugging port:
      // works in locked-down CI/sandbox environments too.
      pipe: true,
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
        // Scenes are usually local files importing local ES modules/assets.
        '--allow-file-access-from-files',
        // Software WebGL (SwiftShader): identical rasterisation on any
        // machine, GPU or not — part of the determinism guarantee.
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      ],
    });
    const page = await browser.newPage();
    await page.setViewport({
      width: Math.round(width / scale),
      height: Math.round(height / scale),
      deviceScaleFactor: scale,
    });
    page.on('pageerror', (err) => console.error(`[seekreel] scene error: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(`[seekreel] scene console: ${msg.text()}`);
    });
    await page.goto(toUrl(input), { waitUntil: 'load', timeout: 60000 });

    if (readyTimeoutMs > 0) {
      await page.waitForFunction('window.__ready === true', { timeout: readyTimeoutMs })
        .catch(() => {
          throw new Error(
            'scene never set window.__ready = true. Set it after assets load, '
            + 'or pass readyTimeoutMs: 0 / --no-ready-wait if your scene is synchronous.',
          );
        });
    }
    const seekName = seekFunction ?? await page.evaluate(
      () => (typeof window.__seek === 'function' ? '__seek'
        : typeof window.__render === 'function' ? '__render' : null),
    );
    if (!seekName) {
      throw new Error('scene exposes no seek function: define window.__seek = (t) => { draw at time t }');
    }

    for (let frame = 0; frame < total; frame += 1) {
      const t = frameTime(frame, fps);
      // The scene must draw synchronously inside __seek (no rAF): the
      // screenshot taken right after must show exactly time t.
      await page.evaluate((name, tt) => window[name](tt), seekName, t);
      await page.screenshot({
        path: path.join(framesDir, `f_${String(frame).padStart(5, '0')}.jpg`),
        type: 'jpeg',
        quality: 94,
      });
      onProgress?.({ frame: frame + 1, total, t });
    }
    await browser.close();
    browser = undefined;

    let captionsPath;
    if (captions?.length) {
      captionsPath = path.join(framesDir, 'captions.ass');
      await writeFile(captionsPath, segmentsToAss(captions, {
        width, height, ...captionOptions,
      }));
    }
    await runFfmpeg(buildEncodeArgs({
      framesPattern: path.join(framesDir, 'f_%05d.jpg'),
      fps, output: path.resolve(output), duration,
      captionsPath, audio, loudnorm, crf, preset,
    }));
    return { output: path.resolve(output), frames: total, framesDir: keepFrames || givenFramesDir ? framesDir : null };
  } finally {
    await browser?.close().catch(() => {});
    if (!keepFrames && !givenFramesDir) {
      await rm(framesDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
