import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/cli.js';
import { buildEncodeArgs, escapeFilterPath } from '../src/ffmpeg.js';
import { frameCount, frameTime, frameTimes } from '../src/time.js';

test('frame timing is exact and wall-clock free', () => {
  assert.equal(frameCount(40, 30), 1200);
  assert.equal(frameCount(0.5, 30), 15);
  assert.equal(frameTime(0, 30), 0);
  assert.equal(frameTime(30, 30), 1);
  assert.deepEqual(frameTimes(1, 4), [0, 0.25, 0.5, 0.75]);
  assert.throws(() => frameCount(0, 30), RangeError);
  assert.throws(() => frameTime(-1, 30), RangeError);
});

test('parseArgs reads a full render command', () => {
  const opts = parseArgs([
    'scene.html', '-o', 'out.mp4', '--duration', '40', '--fps', '30',
    '--captions', 'seg.json', '--audio', 'vo.wav', '--music', 'bed.wav',
    '--music-volume', '0.35', '--no-loudnorm', '--scale', '1.5',
  ]);
  assert.deepEqual(opts.positional, ['scene.html']);
  assert.equal(opts.out, 'out.mp4');
  assert.equal(opts.duration, 40);
  assert.equal(opts.musicVolume, 0.35);
  assert.equal(opts.noLoudnorm, true);
  assert.equal(opts.scale, 1.5);
});

test('parseArgs rejects unknown flags, missing values, bad numbers', () => {
  assert.throws(() => parseArgs(['--bogus']), /unknown flag/);
  assert.throws(() => parseArgs(['-o']), /needs a value/);
  assert.throws(() => parseArgs(['--duration', 'soon']), /needs a number/);
  assert.throws(() => parseArgs(['--duration', '--fps', '30']), /needs a value/);
});

test('buildEncodeArgs: captions + voice + music + loudnorm', () => {
  const args = buildEncodeArgs({
    framesPattern: '/tmp/f_%05d.jpg', fps: 30, output: 'out.mp4', duration: 40,
    captionsPath: '/tmp/captions.ass',
    audio: [{ path: 'vo.wav', volume: 1.2 }, { path: 'bed.wav', volume: 0.35 }],
  });
  const joined = args.join(' ');
  assert.match(joined, /-framerate 30 -i \/tmp\/f_%05d\.jpg -i vo\.wav -i bed\.wav/);
  assert.match(joined, /ass=\/tmp\/captions\.ass,fps=30,format=yuv420p/);
  assert.match(joined, /volume=1\.2,apad=whole_dur=40/);
  assert.match(joined, /amix=inputs=2:duration=first:normalize=0/);
  assert.match(joined, /loudnorm=I=-14:TP=-1\.5:LRA=11/);
  assert.match(joined, /-t 40 -c:v libx264 -preset medium -crf 17 -c:a aac/);
  assert.equal(args[args.length - 1], 'out.mp4');
});

test('buildEncodeArgs: silent video has no audio mapping', () => {
  const args = buildEncodeArgs({ framesPattern: 'f_%05d.jpg', fps: 24, output: 'o.mp4' });
  assert.ok(!args.join(' ').includes('[a]'));
  assert.ok(!args.includes('-c:a'));
  assert.throws(() => buildEncodeArgs({ fps: 30, output: 'o.mp4' }), TypeError);
  assert.throws(() => buildEncodeArgs({ framesPattern: 'f', fps: 0, output: 'o.mp4' }), RangeError);
});

test('escapeFilterPath escapes ffmpeg filter metacharacters', () => {
  assert.equal(escapeFilterPath("C:\\a,b;c[d]'e.ass"), "C\\:\\\\a\\,b\\;c\\[d\\]\\'e.ass");
});
