import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, CornerDownLeft, Copy, X } from 'lucide-react';
import {
  AstroUnit,
  CONSTANTS,
  classifyEmBand,
  computeOrbitState,
  computeSchwarzschildRadiusKm,
  computeSpecialRelativity,
  computeWienPeakNm,
  convertUnits,
  formatSci,
} from '../../engine/astroEngine';

interface ChatboxCalculatorProps {
  onInsertToChat: (text: string) => void;
  onClose: () => void;
}

type CalcTab = 'units' | 'physics';
type UnitDimensionKey = 'length' | 'mass' | 'speed' | 'temp';
type PhysicsPresetKey = 'schwarzschild' | 'kepler' | 'lorentz' | 'wien';

const DIMENSION_OPTIONS: Record<
  UnitDimensionKey,
  { label: string; defaultFrom: AstroUnit; defaultTo: AstroUnit; units: { id: AstroUnit; label: string }[] }
> = {
  length: {
    label: 'Distance',
    defaultFrom: 'au',
    defaultTo: 'lm',
    units: [
      { id: 'au', label: 'AU' },
      { id: 'ly', label: 'Light-years' },
      { id: 'pc', label: 'Parsecs' },
      { id: 'lm', label: 'Light-minutes' },
      { id: 'ls', label: 'Light-seconds' },
      { id: 'km', label: 'Kilometers' },
      { id: 'm', label: 'Meters' },
      { id: 'rsun', label: 'Solar radii' },
      { id: 'rearth', label: 'Earth radii' },
    ],
  },
  mass: {
    label: 'Mass',
    defaultFrom: 'msun',
    defaultTo: 'mearth',
    units: [
      { id: 'msun', label: 'Solar masses' },
      { id: 'mjup', label: 'Jupiter masses' },
      { id: 'mearth', label: 'Earth masses' },
      { id: 'kg', label: 'Kilograms' },
    ],
  },
  speed: {
    label: 'Speed',
    defaultFrom: 'c_speed',
    defaultTo: 'km/s',
    units: [
      { id: 'c_speed', label: 'c (light)' },
      { id: 'km/s', label: 'km/s' },
      { id: 'm/s', label: 'm/s' },
    ],
  },
  temp: {
    label: 'Temp',
    defaultFrom: 'k',
    defaultTo: 'c',
    units: [
      { id: 'k', label: 'Kelvin (K)' },
      { id: 'c', label: 'Celsius (°C)' },
      { id: 'f', label: 'Fahrenheit (°F)' },
    ],
  },
};

export const ChatboxCalculator: React.FC<ChatboxCalculatorProps> = ({
  onInsertToChat,
  onClose,
}) => {
  const [tab, setTab] = useState<CalcTab>('units');

  // Unit converter state
  const [dimension, setDimension] = useState<UnitDimensionKey>('length');
  const [unitValueStr, setUnitValueStr] = useState('1');
  const [fromUnit, setFromUnit] = useState<AstroUnit>('au');
  const [toUnit, setToUnit] = useState<AstroUnit>('lm');
  const [copied, setCopied] = useState(false);

  // Quick physics state
  const [preset, setPreset] = useState<PhysicsPresetKey>('schwarzschild');
  const [massSolarStr, setMassSolarStr] = useState('1');
  const [semiMajorStr, setSemiMajorStr] = useState('1');
  const [centralMassStr, setCentralMassStr] = useState('1');
  const [betaStr, setBetaStr] = useState('0.9');
  const [tempKStr, setTempKStr] = useState('5772');

  const handleDimensionChange = (nextDim: UnitDimensionKey) => {
    setDimension(nextDim);
    setFromUnit(DIMENSION_OPTIONS[nextDim].defaultFrom);
    setToUnit(DIMENSION_OPTIONS[nextDim].defaultTo);
  };

  const conversion = useMemo(() => {
    const val = Number(unitValueStr);
    if (!Number.isFinite(val)) return null;
    return convertUnits(val, fromUnit, toUnit);
  }, [unitValueStr, fromUnit, toUnit]);

  const physicsOutput = useMemo(() => {
    if (preset === 'schwarzschild') {
      const m = Number(massSolarStr);
      if (!Number.isFinite(m) || m <= 0) return null;
      const rsKm = computeSchwarzschildRadiusKm(m * CONSTANTS.M_SUN);
      const summary = `${formatSci(m, 4)} M☉ → r_s = ${formatSci(rsKm, 4)} km`;
      return {
        primary: `${formatSci(rsKm, 4)} km`,
        secondary: rsKm < 0.01 ? `${formatSci(rsKm * 1000, 4)} m` : `Schwarzschild radius`,
        insertText: summary,
      };
    }

    if (preset === 'kepler') {
      const a = Number(semiMajorStr);
      const m = Number(centralMassStr);
      if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(m) || m <= 0) return null;
      const orb = computeOrbitState(m, a, 0);
      const periodStr =
        orb.periodDays >= 730
          ? `${formatSci(orb.periodYears, 4)} yr`
          : `${formatSci(orb.periodDays, 4)} days`;
      return {
        primary: periodStr,
        secondary: `v = ${formatSci(orb.meanSpeedKms, 4)} km/s`,
        insertText: `At a = ${formatSci(a, 4)} AU around ${formatSci(m, 4)} M☉: orbital period = ${periodStr}, mean speed = ${formatSci(orb.meanSpeedKms, 4)} km/s`,
      };
    }

    if (preset === 'lorentz') {
      const b = Number(betaStr);
      if (!Number.isFinite(b) || b < 0 || b >= 1) return null;
      const sr = computeSpecialRelativity(b);
      return {
        primary: `γ = ${formatSci(sr.lorentzGamma, 5)}`,
        secondary: `τ/t = ${formatSci(sr.properTimeRate, 4)} · ${formatSci(sr.speedKms, 5)} km/s`,
        insertText: `At v = ${b}c: γ = ${formatSci(sr.lorentzGamma, 5)}, proper time rate τ/t = ${formatSci(sr.properTimeRate, 4)}`,
      };
    }

    const t = Number(tempKStr);
    if (!Number.isFinite(t) || t <= 0) return null;
    const peakNm = computeWienPeakNm(t);
    const band = classifyEmBand(peakNm);
    return {
      primary: `${formatSci(peakNm, 4)} nm`,
      secondary: band,
      insertText: `At T = ${formatSci(t, 4)} K: Wien peak λ = ${formatSci(peakNm, 4)} nm (${band})`,
    };
  }, [preset, massSolarStr, semiMajorStr, centralMassStr, betaStr, tempKStr]);

  const activeResultSummary =
    tab === 'units'
      ? conversion
        ? `${formatSci(conversion.inputValue, 5)} ${conversion.fromLabel} = ${formatSci(conversion.outputValue, 5)} ${conversion.toLabel}`
        : null
      : physicsOutput?.insertText ?? null;

  const handleCopy = async () => {
    if (!activeResultSummary) return;
    try {
      await navigator.clipboard.writeText(activeResultSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      data-testid="chatbox-calculator"
      className="px-4 pt-3.5 pb-3 border-b border-[var(--m3e-sys-color-outline-variant)]/45 max-h-[44dvh] overflow-y-auto"
    >
      {/* Top row: mode switch + close */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div
          role="tablist"
          aria-label="Calculator mode"
          className="inline-flex items-center p-0.5 rounded-full bg-[var(--m3e-sys-color-surface-container)]"
        >
          {(['units', 'physics'] as const).map((mode) => {
            const active = tab === mode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(mode)}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                    : 'text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
                }`}
              >
                {mode === 'units' ? 'Unit Converter' : 'Quick Physics'}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close astro calculator"
          className="p-1.5 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {tab === 'units' ? (
        <div className="space-y-2.5">
          {/* Dimension selector */}
          <div className="flex flex-wrap gap-1">
            {(Object.keys(DIMENSION_OPTIONS) as UnitDimensionKey[]).map((dim) => {
              const active = dimension === dim;
              return (
                <button
                  key={dim}
                  type="button"
                  onClick={() => handleDimensionChange(dim)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)]'
                      : 'bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
                  }`}
                >
                  {DIMENSION_OPTIONS[dim].label}
                </button>
              );
            })}
          </div>

          {/* Value & unit controls */}
          <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr_auto_1fr] items-center gap-2">
            <input
              type="number"
              step="any"
              aria-label="Input value"
              value={unitValueStr}
              onChange={(e) => setUnitValueStr(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
            />
            <select
              aria-label="From unit"
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value as AstroUnit)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-xs text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)] cursor-pointer"
            >
              {DIMENSION_OPTIONS[dimension].units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              aria-label="Swap units"
              className="justify-self-center p-1.5 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <select
              aria-label="To unit"
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value as AstroUnit)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-xs text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)] cursor-pointer"
            >
              {DIMENSION_OPTIONS[dimension].units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Physics presets */}
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'schwarzschild', label: 'Event Horizon' },
                { id: 'kepler', label: 'Kepler Orbit' },
                { id: 'lorentz', label: 'Lorentz γ' },
                { id: 'wien', label: 'Wien Peak' },
              ] as const
            ).map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)]'
                      : 'bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Preset inputs */}
          {preset === 'schwarzschild' && (
            <label className="flex items-center gap-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
              <span className="shrink-0">Mass (M☉)</span>
              <input
                type="number"
                step="any"
                min="0"
                value={massSolarStr}
                onChange={(e) => setMassSolarStr(e.target.value)}
                className="w-32 px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
              />
            </label>
          )}

          {preset === 'kepler' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
                <span className="shrink-0">a (AU)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={semiMajorStr}
                  onChange={(e) => setSemiMajorStr(e.target.value)}
                  className="w-24 px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
                <span className="shrink-0">Star (M☉)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={centralMassStr}
                  onChange={(e) => setCentralMassStr(e.target.value)}
                  className="w-24 px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
                />
              </label>
            </div>
          )}

          {preset === 'lorentz' && (
            <label className="flex items-center gap-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
              <span className="shrink-0">Velocity (v/c, &lt; 1)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max="0.999999"
                value={betaStr}
                onChange={(e) => setBetaStr(e.target.value)}
                className="w-32 px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
              />
            </label>
          )}

          {preset === 'wien' && (
            <label className="flex items-center gap-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
              <span className="shrink-0">Temperature (K)</span>
              <input
                type="number"
                step="any"
                min="1"
                value={tempKStr}
                onChange={(e) => setTempKStr(e.target.value)}
                className="w-32 px-3 py-1.5 rounded-xl bg-[var(--m3e-sys-color-surface-container)] text-sm font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
              />
            </label>
          )}
        </div>
      )}

      {/* Result readout bar */}
      <div className="mt-2.5 px-3.5 py-2 rounded-2xl bg-[var(--m3e-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          {tab === 'units' ? (
            conversion ? (
              <div className="font-mono tabular-nums text-sm font-medium text-[var(--m3e-sys-color-on-surface)] truncate">
                {formatSci(conversion.outputValue, 5)}{' '}
                <span className="text-xs text-[var(--m3e-sys-color-primary)]">{conversion.toLabel}</span>
              </div>
            ) : (
              <div className="text-xs text-[var(--m3e-sys-color-on-surface-variant)]">Enter a number</div>
            )
          ) : physicsOutput ? (
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono tabular-nums text-sm font-medium text-[var(--m3e-sys-color-on-surface)]">
                {physicsOutput.primary}
              </span>
              <span className="text-[11px] font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
                {physicsOutput.secondary}
              </span>
            </div>
          ) : (
            <div className="text-xs text-[var(--m3e-sys-color-on-surface-variant)]">Enter a valid value</div>
          )}
        </div>

        {activeResultSummary && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy calculation"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-highest)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3 h-3 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => onInsertToChat(activeResultSummary)}
              aria-label="Insert result into chatbox"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)] hover:brightness-105 transition-all cursor-pointer"
            >
              <CornerDownLeft className="w-3 h-3" aria-hidden="true" />
              <span>Insert</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
