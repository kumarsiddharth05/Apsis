import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOrbitState,
  computeSpecialRelativity,
  computeGravitationalRelativity,
  computeHohmannTransfer,
  computeSchwarzschildRadiusKm,
  computeSpectrum,
  computeTelemetry,
  convertUnits,
  CONSTANTS,
} from './astroEngine';
import { CELESTIAL_CATALOG, resolveBody } from './catalog';
import { detectLocalConversionIntent } from './unitIntent';

test('Schwarzschild radius of 1 solar mass is ~2.953 km', () => {
  const rs = computeSchwarzschildRadiusKm(CONSTANTS.M_SUN);
  assert.ok(Math.abs(rs - 2.95325) < 0.01, `Expected ~2.953 km, got ${rs}`);
});

test('Kepler orbit for Earth at 1 AU gives ~365.25 days and ~29.78 km/s', () => {
  const orbit = computeOrbitState(1.0, 1.0, 0.0167, Math.PI / 2);
  assert.ok(Math.abs(orbit.periodDays - 365.25) < 0.5);
  assert.ok(Math.abs(orbit.meanSpeedKms - 29.78) < 0.1);
  assert.ok(orbit.perihelionSpeedKms > orbit.aphelionSpeedKms);
});

test('Orbit parameters clamp safely on extreme inputs', () => {
  const orbit = computeOrbitState(-5, 0, 1.5);
  assert.equal(orbit.centralMassSolar, 0.01);
  assert.equal(orbit.semiMajorAxisAU, 0.01);
  assert.equal(orbit.eccentricity, 0.99);
});

test('Special relativity at 0.99c gives Lorentz factor ~7.0888', () => {
  const sr = computeSpecialRelativity(0.99);
  assert.ok(Math.abs(sr.lorentzGamma - 7.088812) < 0.001);
  assert.ok(Math.abs(sr.properTimeRate - 1 / 7.088812) < 0.001);
});

test('Gravitational time dilation at r = 2 r_s is sqrt(0.5)', () => {
  const gr = computeGravitationalRelativity(2.0);
  assert.ok(Math.abs(gr.timeDilationFactor - Math.SQRT1_2) < 1e-6);
});

test('Hohmann transfer Earth to Mars computes ~259 days and ~5.59 km/s total delta-v', () => {
  const tr = computeHohmannTransfer('earth', 'mars');
  assert.equal(tr.isOutbound, true);
  assert.ok(Math.abs(tr.timeOfFlightDays - 258.9) < 2.0, `Got ${tr.timeOfFlightDays}`);
  assert.ok(Math.abs(tr.totalDeltaVKms - 5.59) < 0.15, `Got ${tr.totalDeltaVKms}`);
  assert.ok(Math.abs(tr.phaseAngleDeg - 44.3) < 2.0, `Got ${tr.phaseAngleDeg}`);
});

test('Spectrum redshift z=1.0 doubles rest H-alpha wavelength', () => {
  const spec = computeSpectrum(1.0, 'h_alpha');
  assert.ok(Math.abs(spec.observedWavelengthNm - 1312.56) < 0.05);
  assert.equal(spec.emBand, 'Near-Infrared');
});

test('Telemetry resolves unknown bodies cleanly and computes Mars gravity ~3.72 m/s^2', () => {
  const mars = resolveBody('Mars');
  assert.ok(mars);
  const tel = computeTelemetry(mars);
  assert.ok(Math.abs(tel.surfaceGravityMs2 - 3.72) < 0.05);
  assert.equal(resolveBody('nonexistent_world_xyz'), null);
  assert.equal(resolveBody('Sgr A*')?.id, CELESTIAL_CATALOG.sagittarius_a.id);
});

test('Unit conversions and zero-LLM intent detection are exact', () => {
  const res = detectLocalConversionIntent('5 AU to light-minutes');
  assert.ok(res);
  assert.ok(Math.abs(res.outputValue - 41.584) < 0.05, `Got ${res.outputValue}`);

  const temp = convertUnits(100, 'c', 'k');
  assert.ok(temp);
  assert.equal(temp.outputValue, 373.15);

  assert.equal(detectLocalConversionIntent('Why does time slow near a black hole?'), null);
});
