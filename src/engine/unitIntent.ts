import { AstroUnit, UnitConversionOutput, convertUnits } from './astroEngine';

const UNIT_TOKENS: Record<string, AstroUnit> = {
  m: 'm',
  meter: 'm',
  meters: 'm',
  km: 'km',
  kilometer: 'km',
  kilometers: 'km',
  au: 'au',
  'astronomical unit': 'au',
  'astronomical units': 'au',
  ly: 'ly',
  'light year': 'ly',
  'light years': 'ly',
  'light-year': 'ly',
  'light-years': 'ly',
  pc: 'pc',
  parsec: 'pc',
  parsecs: 'pc',
  ls: 'ls',
  'light second': 'ls',
  'light seconds': 'ls',
  'light-second': 'ls',
  'light-seconds': 'ls',
  lm: 'lm',
  'light minute': 'lm',
  'light minutes': 'lm',
  'light-minute': 'lm',
  'light-minutes': 'lm',
  rsun: 'rsun',
  'solar radius': 'rsun',
  'solar radii': 'rsun',
  rearth: 'rearth',
  'earth radius': 'rearth',
  'earth radii': 'rearth',
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  mearth: 'mearth',
  'earth mass': 'mearth',
  'earth masses': 'mearth',
  mjup: 'mjup',
  'jupiter mass': 'mjup',
  'jupiter masses': 'mjup',
  msun: 'msun',
  'solar mass': 'msun',
  'solar masses': 'msun',
  k: 'k',
  kelvin: 'k',
  c: 'c',
  celsius: 'c',
  f: 'f',
  fahrenheit: 'f',
  'm/s': 'm/s',
  'km/s': 'km/s',
  c_speed: 'c_speed',
};

function normalizeUnitToken(raw: string, isSpeedContext: boolean): AstroUnit | null {
  const cleaned = raw.trim().toLowerCase().replace(/^°/, '');
  if (cleaned === 'c' && isSpeedContext) return 'c_speed';
  return UNIT_TOKENS[cleaned] ?? null;
}

/**
 * Detects pure deterministic unit conversion queries so they resolve in < 1ms without an LLM roundtrip.
 * Examples:
 * - "10 ly to km"
 * - "5 AU to light-minutes"
 * - "convert 4.24 ly to parsecs"
 * - "0.5 c to km/s"
 */
export function detectLocalConversionIntent(query: string): UnitConversionOutput | null {
  const trimmed = query.trim();
  if (trimmed.length > 90) return null;

  const regex =
    /^(?:convert\s+|what\s+is\s+)?([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*([a-zA-Z°/ -]+?)\s+(?:to|in|into|as)\s+([a-zA-Z°/ -]+?)\??$/i;
  const match = trimmed.match(regex);
  if (!match) return null;

  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;

  const rawFrom = match[2].trim();
  const rawTo = match[3].trim();
  const speedHint = /m\/s|km\/s/i.test(rawFrom) || /m\/s|km\/s/i.test(rawTo);

  const fromUnit = normalizeUnitToken(rawFrom, speedHint);
  const toUnit = normalizeUnitToken(rawTo, speedHint);
  if (!fromUnit || !toUnit) return null;

  return convertUnits(value, fromUnit, toUnit);
}
