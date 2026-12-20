import test from 'node:test';
import assert from 'node:assert/strict';
import { ThinkAndSseStreamParser } from './sseStreamParser';

test('separates delta.reasoning_content and delta.reasoning from delta.content', () => {
  const parser = new ThinkAndSseStreamParser();
  const frame1 =
    'data: ' +
    JSON.stringify({ choices: [{ delta: { reasoning_content: 'Step 1: orbital v. ' } }] }) +
    '\n\n';
  const frame2 =
    'data: ' +
    JSON.stringify({ choices: [{ delta: { reasoning: 'Check Kepler.' } }] }) +
    '\n\n';
  const frame3 =
    'data: ' +
    JSON.stringify({ choices: [{ delta: { content: '::orbit[central_mass=1.0 a=1.0 e=0.017]' } }] }) +
    '\n\n';
  const frame4 = 'data: [DONE]\n\n';

  const r1 = parser.feedSseChunk(frame1 + frame2);
  assert.equal(r1.reasoningDelta, 'Step 1: orbital v. Check Kepler.');
  assert.equal(r1.contentDelta, '');
  assert.equal(r1.done, false);

  const r2 = parser.feedSseChunk(frame3 + frame4);
  assert.equal(r2.contentDelta, '::orbit[central_mass=1.0 a=1.0 e=0.017]');
  assert.equal(r2.reasoningDelta, '');
  assert.equal(r2.done, true);
});

test('handles SSE frames split mid-line across chunks', () => {
  const parser = new ThinkAndSseStreamParser();
  const full =
    'data: ' +
    JSON.stringify({ choices: [{ delta: { content: 'Hello cosmos' } }] }) +
    '\n\n';

  const mid = Math.floor(full.length / 2);
  const part1 = parser.feedSseChunk(full.slice(0, mid));
  assert.equal(part1.contentDelta, '');

  const part2 = parser.feedSseChunk(full.slice(mid));
  assert.equal(part2.contentDelta, 'Hello cosmos');
});

test('isolates <think>...</think> split across arbitrarily tiny token chunks', () => {
  const parser = new ThinkAndSseStreamParser();
  const tokens = [
    'Pre ',
    '<th',
    'ink>',
    'hidden internal ',
    'derivation</th',
    'ink>',
    '\n::telemetry[body=mars]',
  ];

  let outContent = '';
  let outReasoning = '';

  for (const tok of tokens) {
    const sse =
      'data: ' + JSON.stringify({ choices: [{ delta: { content: tok } }] }) + '\n\n';
    const res = parser.feedSseChunk(sse);
    outContent += res.contentDelta;
    outReasoning += res.reasoningDelta;
  }
  const flushed = parser.flush();
  outContent += flushed.contentDelta;
  outReasoning += flushed.reasoningDelta;

  assert.equal(outContent, 'Pre \n::telemetry[body=mars]');
  assert.equal(outReasoning, 'hidden internal derivation');
});
