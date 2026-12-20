import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectiveLine, parseObservatoryStream } from './directiveParser';

test('parseDirectiveLine validates and clamps orbit and relativity directives', () => {
  const orbit = parseDirectiveLine('::orbit[central_mass=2.5 a=1.5 e=1.4 body=TestWorld]');
  assert.ok(orbit && orbit.type === 'orbit');
  assert.equal(orbit.centralMass, 2.5);
  assert.equal(orbit.e, 0.99);
  assert.equal(orbit.bodyLabel, 'TestWorld');

  const rel = parseDirectiveLine('::relativity[mode=velocity value=0.99]');
  assert.ok(rel && rel.type === 'relativity');
  assert.equal(rel.mode, 'velocity');
  assert.equal(rel.value, 0.99);
});

test('parseDirectiveLine suppresses unknown or malformed directives', () => {
  assert.equal(parseDirectiveLine('::unknown_widget[foo=bar]'), null);
  assert.equal(parseDirectiveLine('::media[caption="No query provided"]'), null);
});

test('parseObservatoryStream buffers incomplete trailing :: line while streaming', () => {
  const partial = 'Time slows by a factor of $\\gamma$.\n\n::relativity[mode=vel';
  const streamingSegments = parseObservatoryStream(partial, 'msg1', true);
  assert.equal(streamingSegments.length, 1);
  assert.equal(streamingSegments[0].kind, 'markdown');

  const complete = 'Time slows by a factor of $\\gamma$.\n\n::relativity[mode=velocity value=0.99]\n\nMore prose.';
  const finalSegments = parseObservatoryStream(complete, 'msg1', false);
  assert.equal(finalSegments.length, 3);
  assert.equal(finalSegments[0].kind, 'markdown');
  assert.equal(finalSegments[1].kind, 'directive');
  assert.equal(finalSegments[2].kind, 'markdown');
});
