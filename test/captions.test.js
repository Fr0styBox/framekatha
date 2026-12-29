import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAssTime, formatSrtTime, segmentWords, chunkPhrases,
  segmentsToAss, segmentsToSrt,
} from '../src/captions.js';

test('formatAssTime / formatSrtTime', () => {
  assert.equal(formatAssTime(0), '0:00:00.00');
  assert.equal(formatAssTime(65.5), '0:01:05.50');
  assert.equal(formatAssTime(3661.25), '1:01:01.25');
  assert.equal(formatSrtTime(65.5), '00:01:05,500');
  assert.equal(formatSrtTime(0), '00:00:00,000');
});

test('segmentWords distributes timings weighted by word length', () => {
  const words = segmentWords({ start: 0, end: 4, text: 'a longerword' });
  assert.equal(words.length, 2);
  assert.equal(words[0].start, 0);
  assert.equal(words[1].end, 4);
  assert.ok(words[1].end - words[1].start > words[0].end - words[0].start);
  // Contiguous: no gaps or overlaps.
  assert.equal(words[0].end, words[1].start);
});

test('segmentWords passes through explicit word timings', () => {
  const words = segmentWords({
    start: 1, end: 2,
    words: [{ word: 'hi', start: 1, end: 1.4 }, { text: 'there', start: 1.4, end: 2 }],
  });
  assert.deepEqual(words.map((w) => w.word), ['hi', 'there']);
});

test('segmentWords rejects bad input', () => {
  assert.throws(() => segmentWords({ start: 2, end: 1, text: 'x' }), RangeError);
  assert.throws(() => segmentWords({ start: 0, end: 1, text: '  ' }), TypeError);
  assert.throws(() => segmentWords(null), TypeError);
});

test('chunkPhrases avoids a one-word orphan tail', () => {
  const words = ['a', 'b', 'c', 'd'].map((word) => ({ word }));
  assert.deepEqual(chunkPhrases(words, 3).map((p) => p.length), [2, 2]);
  const seven = Array.from({ length: 7 }, (_, i) => ({ word: `w${i}` }));
  assert.deepEqual(chunkPhrases(seven, 3).map((p) => p.length), [3, 2, 2]);
  assert.deepEqual(chunkPhrases(words, 1).map((p) => p.length), [1, 1, 1, 1]);
});

test('segmentsToAss highlights the active word, one event per word', () => {
  const ass = segmentsToAss([{ start: 0, end: 3, text: 'seek every frame' }]);
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /PlayResY: 1920/);
  const dialogues = ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
  assert.equal(dialogues.length, 3);
  // First event highlights "seek", last highlights "frame".
  assert.match(dialogues[0], /\{\\c&H0000D7FF\}seek\{\\c&H00FFFFFF\} every frame/);
  assert.match(dialogues[2], /seek every \{\\c&H0000D7FF\}frame/);
  assert.match(dialogues[0], /Dialogue: 0,0:00:00\.00,/);
});

test('segmentsToAss without highlight emits one event per phrase', () => {
  const ass = segmentsToAss(
    [{ start: 0, end: 4, text: 'one two three four' }],
    { highlight: false },
  );
  const dialogues = ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
  assert.equal(dialogues.length, 2);
  assert.match(dialogues[0], /,,one two$/);
});

test('segmentsToAss escapes ASS control characters', () => {
  const ass = segmentsToAss([{ start: 0, end: 1, text: 'a{b}c' }], { highlight: false });
  assert.match(ass, /a\\\{b\\\}c/);
});

test('segmentsToSrt emits numbered cues', () => {
  const srt = segmentsToSrt([{ start: 0.5, end: 2.5, text: 'hello vertical world' }]);
  assert.match(srt, /^1\n00:00:00,500 --> 00:00:02,500\nhello vertical world\n$/);
});

test('segmentsToAss scales caption size with PlayRes', () => {
  const small = segmentsToAss([{ start: 0, end: 1, text: 'hi there' }], { width: 540, height: 960 });
  assert.match(small, /Style: Cap,DejaVu Sans,37,/);
  assert.match(small, /,200,1$/m); // marginV halved too
  const explicit = segmentsToAss([{ start: 0, end: 1, text: 'hi there' }], { width: 540, height: 960, fontSize: 50 });
  assert.match(explicit, /Style: Cap,DejaVu Sans,50,/);
});

test('caption builders reject empty segment lists', () => {
  assert.throws(() => segmentsToAss([]), TypeError);
  assert.throws(() => segmentsToSrt('nope'), TypeError);
});
