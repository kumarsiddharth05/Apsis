import { CELESTIAL_CATALOG, CelestialBody, SPECTRAL_LINES, resolveBody } from './catalog';

export const CONSTANTS = {
  G: 6.67430e-11, // m^3 kg^-1 s^-2
  c: 299792458, // m/s
  M_SUN: 1.98847e30, // kg
  R_SUN_KM: 696340, // km
  M_EARTH: 5.9722e24, // kg
  R_EARTH_KM: 6371.0, // km
  M_JUPITER: 1.8982e27, // kg
  AU_KM: 149597870.7, // km
  LY_KM: 9.4607304725808e12, // km
  PC_KM: 3.0856775814913673e13, // km
  SIGMA_SB: 5.670374419e-8, // W m^-2 K^-4
  WIEN_B_NM_K: 2.897771955e6, // nm * K
  G0: 9.80665, // m/s^2
  H0_KM_S_MPC: 67.4, // Planck 2018 km/s/Mpc
  SECONDS_PER_DAY: 86400,
  DAYS_PER_YEAR: 365.256363,
} as const;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export interface TelemetryReport {
  body: CelestialBody;
  surfaceGravityMs2: number;
  surfaceGravityG: number;
  escapeVelocityKms: number;
  schwarzschildRadiusKm: number;
  meanDensityKgM3: number;
  massEarthRatios: number;
  massSolarRatios: number;
  radiusEarthRatios: number;
  computedOrbitalPeriodDays: number | null;
  meanOrbitalSpeedKms: number | null;
}

export function computeSchwarzschildRadiusKm(massKg: number): number {
  return (2 * CONSTANTS.G * massKg) / (CONSTANTS.c * CONSTANTS.c * 1000);
}

export function computeTelemetry(body: CelestialBody): TelemetryReport {
  const radiusM = body.radiusKm * 1000;
  const gMs2 = (CONSTANTS.G * body.massKg) / (radiusM * radiusM);
  const vEscKms = Math.sqrt((2 * CONSTANTS.G * body.massKg) / radiusM) / 1000;
  const rSKm = computeSchwarzschildRadiusKm(body.massKg);
  const volumeM3 = (4 / 3) * Math.PI * Math.pow(radiusM, 3);
  const density = body.massKg / volumeM3;

  let periodDays: number | null = body.orbitalPeriodDays ?? null;
  let meanSpeedKms: number | null = null;

  if (body.semiMajorAxisAU && body.parentId) {
    const parent = CELESTIAL_CATALOG[body.parentId];
    if (parent) {
      const aM = body.semiMajorAxisAU * CONSTANTS.AU_KM * 1000;
      const mu = CONSTANTS.G * parent.massKg;
      const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(aM, 3) / mu);
      if (periodDays === null) {
        periodDays = periodSec / CONSTANTS.SECONDS_PER_DAY;
      }
      meanSpeedKms = Math.sqrt(mu / aM) / 1000;
    }
  }

  return {
    body,
    surfaceGravityMs2: gMs2,
    surfaceGravityG: gMs2 / CONSTANTS.G0,
    escapeVelocityKms: vEscKms,
    schwarzschildRadiusKm: rSKm,
    meanDensityKgM3: density,
    massEarthRatios: body.massKg / CONSTANTS.M_EARTH,
    massSolarRatios: body.massKg / CONSTANTS.M_SUN,
    radiusEarthRatios: body.radiusKm / CONSTANTS.R_EARTH_KM,
    computedOrbitalPeriodDays: periodDays,
    meanOrbitalSpeedKms: meanSpeedKms,
  };
}

export interface OrbitComputation {
  centralMassSolar: number;
  semiMajorAxisAU: number;
  eccentricity: number;
  perihelionAU: number;
  aphelionAU: number;
  periodDays: number;
  periodYears: number;
  instantRadiusAU: number;
  instantSpeedKms: number;
  perihelionSpeedKms: number;
  aphelionSpeedKms: number;
  meanSpeedKms: number;
  specificEnergyMJkg: number;
}

export function computeOrbitState(
  centralMassSolar: number,
  semiMajorAxisAU: number,
  eccentricity: number,
  trueAnomalyRad = 0
): OrbitComputation {
  const mSolar = clamp(centralMassSolar, 0.01, 100);
  const aAU = clamp(semiMajorAxisAU, 0.01, 100);
  const e = clamp(eccentricity, 0, 0.99);

  const mu = CONSTANTS.G * mSolar * CONSTANTS.M_SUN;
  const aM = aAU * CONSTANTS.AU_KM * 1000;

  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(aM, 3) / mu);
  const periodDays = periodSec / CONSTANTS.SECONDS_PER_DAY;
  const periodYears = periodDays / CONSTANTS.DAYS_PER_YEAR;

  const perihelionAU = aAU * (1 - e);
  const aphelionAU = aAU * (1 + e);

  const rAU = (aAU * (1 - e * e)) / (1 + e * Math.cos(trueAnomalyRad));
  const rM = rAU * CONSTANTS.AU_KM * 1000;
  const rpM = perihelionAU * CONSTANTS.AU_KM * 1000;
  const raM = aphelionAU * CONSTANTS.AU_KM * 1000;

  const visViva = (distM: number) => Math.sqrt(Math.max(0, mu * (2 / distM - 1 / aM))) / 1000;

  return {
    centralMassSolar: mSolar,
    semiMajorAxisAU: aAU,
    eccentricity: e,
    perihelionAU,
    aphelionAU,
    periodDays,
    periodYears,
    instantRadiusAU: rAU,
    instantSpeedKms: visViva(rM),
    perihelionSpeedKms: visViva(rpM),
    aphelionSpeedKms: visViva(raM),
    meanSpeedKms: (2 * Math.PI * aM) / (periodSec * 1000),
    specificEnergyMJkg: -mu / (2 * aM * 1e6),
  };
}

export interface SpecialRelativityResult {
  beta: number;
  speedKms: number;
  lorentzGamma: number;
  properTimeRate: number;
  lengthContractionFactor: number;
  kineticEnergyMc2: number;
  rapidity: number;
  observerSecondsPerTravelerSecond: number;
}

export function computeSpecialRelativity(betaInput: number): SpecialRelativityResult {
  const beta = clamp(betaInput, 0, 0.999999);
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  return {
    beta,
    speedKms: (beta * CONSTANTS.c) / 1000,
    lorentzGamma: gamma,
    properTimeRate: 1 / gamma,
    lengthContractionFactor: 1 / gamma,
    kineticEnergyMc2: gamma - 1,
    rapidity: Math.atanh(beta),
    observerSecondsPerTravelerSecond: gamma,
  };
}

export interface GravitationalRelativityResult {
  radiusInRs: number;
  timeDilationFactor: number; // dTau / dt
  observerRateRatio: number; // dt / dTau
  gravitationalRedshiftZ: number;
  escapeVelocityC: number;
}

export function computeGravitationalRelativity(radiusInRsInput: number): GravitationalRelativityResult {
  const rOverRs = clamp(radiusInRsInput, 1.001, 1000);
  const dilation = Math.sqrt(1 - 1 / rOverRs);
  const zGrav = 1 / dilation - 1;
  return {
    radiusInRs: rOverRs,
    timeDilationFactor: dilation,
    observerRateRatio: 1 / dilation,
    gravitationalRedshiftZ: zGrav,
    escapeVelocityC: Math.sqrt(1 / rOverRs),
  };
}

export interface HohmannTransferResult {
  fromBody: CelestialBody;
  toBody: CelestialBody;
  r1AU: number;
  r2AU: number;
  transferSemiMajorAU: number;
  departureOrbitalSpeedKms: number;
  targetOrbitalSpeedKms: number;
  deltaV1Kms: number;
  deltaV2Kms: number;
  totalDeltaVKms: number;
  timeOfFlightDays: number;
  timeOfFlightMonths: number;
  phaseAngleDeg: number;
  synodicPeriodDays: number;
  isOutbound: boolean;
}

export function computeHohmannTransfer(fromId: string, toId: string): HohmannTransferResult {
  const fallbackFrom = CELESTIAL_CATALOG.earth;
  const fallbackTo = CELESTIAL_CATALOG.mars;

  let fromBody = resolveBody(fromId) ?? fallbackFrom;
  let toBody = resolveBody(toId) ?? fallbackTo;

  if (!fromBody.semiMajorAxisAU || fromBody.parentId !== 'sun') fromBody = fallbackFrom;
  if (!toBody.semiMajorAxisAU || toBody.parentId !== 'sun') toBody = fallbackTo;
  if (fromBody.id === toBody.id) {
    toBody = fromBody.id === 'mars' ? CELESTIAL_CATALOG.earth : CELESTIAL_CATALOG.mars;
  }

  const r1AU = fromBody.semiMajorAxisAU!;
  const r2AU = toBody.semiMajorAxisAU!;
  const r1M = r1AU * CONSTANTS.AU_KM * 1000;
  const r2M = r2AU * CONSTANTS.AU_KM * 1000;
  const mu = CONSTANTS.G * CONSTANTS.M_SUN;

  const aTransM = (r1M + r2M) / 2;
  const v1 = Math.sqrt(mu / r1M);
  const v2 = Math.sqrt(mu / r2M);
  const vt1 = Math.sqrt(mu * (2 / r1M - 1 / aTransM));
  const vt2 = Math.sqrt(mu * (2 / r2M - 1 / aTransM));

  const dv1 = Math.abs(vt1 - v1) / 1000;
  const dv2 = Math.abs(v2 - vt2) / 1000;

  const tofSec = Math.PI * Math.sqrt(Math.pow(aTransM, 3) / mu);
  const tofDays = tofSec / CONSTANTS.SECONDS_PER_DAY;

  const t1Days = (2 * Math.PI * Math.sqrt(Math.pow(r1M, 3) / mu)) / CONSTANTS.SECONDS_PER_DAY;
  const t2Days = (2 * Math.PI * Math.sqrt(Math.pow(r2M, 3) / mu)) / CONSTANTS.SECONDS_PER_DAY;

  // Angular velocity of target in deg/day
  const omega2DegPerDay = 360 / t2Days;
  let phaseDeg = 180 - omega2DegPerDay * tofDays;
  while (phaseDeg > 180) phaseDeg -= 360;
  while (phaseDeg < -180) phaseDeg += 360;

  const synodicPeriodDays = 1 / Math.abs(1 / t1Days - 1 / t2Days);

  return {
    fromBody,
    toBody,
    r1AU,
    r2AU,
    transferSemiMajorAU: (r1AU + r2AU) / 2,
    departureOrbitalSpeedKms: v1 / 1000,
    targetOrbitalSpeedKms: v2 / 1000,
    deltaV1Kms: dv1,
    deltaV2Kms: dv2,
    totalDeltaVKms: dv1 + dv2,
    timeOfFlightDays: tofDays,
    timeOfFlightMonths: tofDays / 30.4375,
    phaseAngleDeg: phaseDeg,
    synodicPeriodDays,
    isOutbound: r2AU > r1AU,
  };
}

export interface SpectrumComputation {
  z: number;
  restWavelengthNm: number;
  observedWavelengthNm: number;
  wavelengthShiftNm: number;
  relativisticBeta: number;
  recessionSpeedKms: number;
  lowZHubbleDistanceMpc: number | null;
  emBand: string;
  rgbHex: string;
}

export function classifyEmBand(wavelengthNm: number): string {
  if (wavelengthNm < 0.01) return 'Gamma-ray';
  if (wavelengthNm < 10) return 'X-ray';
  if (wavelengthNm < 380) return 'Ultraviolet';
  if (wavelengthNm <= 750) return 'Visible';
  if (wavelengthNm <= 2500) return 'Near-Infrared';
  if (wavelengthNm <= 25000) return 'Mid-Infrared';
  if (wavelengthNm <= 1e6) return 'Far-Infrared';
  return 'Microwave / Radio';
}

export function wavelengthNmToHex(wavelengthNm: number): string {
  if (wavelengthNm < 380) return '#7B6D9E';
  if (wavelengthNm > 750) return '#9A4848';

  let r = 0;
  let g = 0;
  let b = 0;
  if (wavelengthNm < 440) {
    r = -(wavelengthNm - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (wavelengthNm < 490) {
    r = 0;
    g = (wavelengthNm - 440) / (490 - 440);
    b = 1;
  } else if (wavelengthNm < 510) {
    r = 0;
    g = 1;
    b = -(wavelengthNm - 510) / (510 - 490);
  } else if (wavelengthNm < 580) {
    r = (wavelengthNm - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (wavelengthNm < 645) {
    r = 1;
    g = -(wavelengthNm - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (wavelengthNm < 420) {
    factor = 0.3 + (0.7 * (wavelengthNm - 380)) / (420 - 380);
  } else if (wavelengthNm > 700) {
    factor = 0.3 + (0.7 * (750 - wavelengthNm)) / (750 - 700);
  }

  const toChannel = (c: number) =>
    Math.round(255 * Math.pow(Math.max(0, c * factor), 0.8))
      .toString(16)
      .padStart(2, '0');

  return `#${toChannel(r)}${toChannel(g)}${toChannel(b)}`;
}

export function computeWienPeakNm(tempK: number): number {
  return CONSTANTS.WIEN_B_NM_K / clamp(tempK, 2.725, 1e8);
}

export function blackbodyTempToHex(tempK: number): string {
  const t = clamp(tempK, 1000, 40000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }

  const ch = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

export function computeSpectrum(zInput: number, lineIdOrNm: string | number): SpectrumComputation {
  const z = clamp(zInput, -0.9, 12.0);
  const restNm =
    typeof lineIdOrNm === 'number'
      ? clamp(lineIdOrNm, 0.01, 1e6)
      : SPECTRAL_LINES[lineIdOrNm]?.restWavelengthNm ?? SPECTRAL_LINES.h_alpha.restWavelengthNm;

  const observedNm = restNm * (1 + z);
  const onePlusZSq = Math.pow(1 + z, 2);
  const beta = (onePlusZSq - 1) / (onePlusZSq + 1);
  const speedKms = (beta * CONSTANTS.c) / 1000;
  const lowZDistance = z > 0 && z <= 0.3 ? (speedKms / CONSTANTS.H0_KM_S_MPC) : null;

  return {
    z,
    restWavelengthNm: restNm,
    observedWavelengthNm: observedNm,
    wavelengthShiftNm: observedNm - restNm,
    relativisticBeta: beta,
    recessionSpeedKms: speedKms,
    lowZHubbleDistanceMpc: lowZDistance,
    emBand: classifyEmBand(observedNm),
    rgbHex: wavelengthNmToHex(observedNm),
  };
}

export type AstroUnit =
  | 'm'
  | 'km'
  | 'au'
  | 'ly'
  | 'pc'
  | 'ls'
  | 'lm'
  | 'rsun'
  | 'rearth'
  | 'kg'
  | 'mearth'
  | 'mjup'
  | 'msun'
  | 'k'
  | 'c'
  | 'f'
  | 'm/s'
  | 'km/s'
  | 'c_speed';

type UnitDimension = 'length' | 'mass' | 'temp' | 'speed';

const UNIT_META: Record<AstroUnit, { dim: UnitDimension; toBase: number; label: string }> = {
  m: { dim: 'length', toBase: 1, label: 'meters' },
  km: { dim: 'length', toBase: 1000, label: 'kilometers' },
  au: { dim: 'length', toBase: CONSTANTS.AU_KM * 1000, label: 'AU' },
  ly: { dim: 'length', toBase: CONSTANTS.LY_KM * 1000, label: 'light-years' },
  pc: { dim: 'length', toBase: CONSTANTS.PC_KM * 1000, label: 'parsecs' },
  ls: { dim: 'length', toBase: CONSTANTS.c, label: 'light-seconds' },
  lm: { dim: 'length', toBase: CONSTANTS.c * 60, label: 'light-minutes' },
  rsun: { dim: 'length', toBase: CONSTANTS.R_SUN_KM * 1000, label: 'solar radii' },
  rearth: { dim: 'length', toBase: CONSTANTS.R_EARTH_KM * 1000, label: 'Earth radii' },
  kg: { dim: 'mass', toBase: 1, label: 'kilograms' },
  mearth: { dim: 'mass', toBase: CONSTANTS.M_EARTH, label: 'Earth masses' },
  mjup: { dim: 'mass', toBase: CONSTANTS.M_JUPITER, label: 'Jupiter masses' },
  msun: { dim: 'mass', toBase: CONSTANTS.M_SUN, label: 'solar masses' },
  k: { dim: 'temp', toBase: 1, label: 'K' },
  c: { dim: 'temp', toBase: 1, label: '°C' },
  f: { dim: 'temp', toBase: 1, label: '°F' },
  'm/s': { dim: 'speed', toBase: 1, label: 'm/s' },
  'km/s': { dim: 'speed', toBase: 1000, label: 'km/s' },
  c_speed: { dim: 'speed', toBase: CONSTANTS.c, label: 'c (speed of light)' },
};

export interface UnitConversionOutput {
  inputValue: number;
  fromUnit: AstroUnit;
  toUnit: AstroUnit;
  outputValue: number;
  fromLabel: string;
  toLabel: string;
  formulaNote: string;
}

export function convertUnits(value: number, fromUnit: AstroUnit, toUnit: AstroUnit): UnitConversionOutput | null {
  const fromMeta = UNIT_META[fromUnit];
  const toMeta = UNIT_META[toUnit];
  if (!fromMeta || !toMeta || fromMeta.dim !== toMeta.dim || !Number.isFinite(value)) {
    return null;
  }

  let outputValue: number;
  let formulaNote = '';

  if (fromMeta.dim === 'temp') {
    let kelvin = value;
    if (fromUnit === 'c') kelvin = value + 273.15;
    if (fromUnit === 'f') kelvin = ((value - 32) * 5) / 9 + 273.15;

    if (toUnit === 'k') outputValue = kelvin;
    else if (toUnit === 'c') outputValue = kelvin - 273.15;
    else outputValue = ((kelvin - 273.15) * 9) / 5 + 32;

    formulaNote = 'Exact thermodynamic Kelvin temperature scale offset (T_K = T_C + 273.15).';
  } else {
    const baseSI = value * fromMeta.toBase;
    outputValue = baseSI / toMeta.toBase;
    formulaNote = `1 ${fromMeta.label} = ${formatSci(fromMeta.toBase / toMeta.toBase)} ${toMeta.label}`;
  }

  return {
    inputValue: value,
    fromUnit,
    toUnit,
    outputValue,
    fromLabel: fromMeta.label,
    toLabel: toMeta.label,
    formulaNote,
  };
}

export function formatSci(val: number, sigDigits = 4): string {
  if (!Number.isFinite(val)) return '—';
  if (val === 0) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e5 || abs < 1e-3) {
    return val.toExponential(sigDigits - 1).replace('e+', '×10^').replace('e', '×10^');
  }
  return Number(val.toPrecision(sigDigits)).toLocaleString('en-US', { maximumSignificantDigits: sigDigits });
}
