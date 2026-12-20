import React, { useEffect, useMemo, useState } from 'react';
import { CELESTIAL_CATALOG, CelestialBody, resolveBody } from '../../engine/catalog';
import { clamp, formatSci } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface ScaleLabProps {
  labId: string;
  initialObjects: string[];
  initialMode: 'diameter' | 'distance';
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

export const ScaleLab: React.FC<ScaleLabProps> = ({
  labId,
  initialObjects,
  initialMode,
  onStateChange,
}) => {
  const [scaleType, setScaleType] = useState<'log' | 'linear'>('log');
  const [mode, setMode] = useState<'diameter' | 'distance'>(initialMode);
  const [magnificationExp, setMagnificationExp] = useState<number>(0); // log10 zoom offset

  const bodies: CelestialBody[] = useMemo(() => {
    const resolved = initialObjects
      .map((id) => resolveBody(id))
      .filter((b): b is CelestialBody => Boolean(b));
    return resolved.length >= 2
      ? resolved
      : [CELESTIAL_CATALOG.earth, CELESTIAL_CATALOG.jupiter, CELESTIAL_CATALOG.sun];
  }, [initialObjects]);

  const values = useMemo(() => {
    return bodies.map((b) => {
      const valKm =
        mode === 'diameter'
          ? b.radiusKm * 2
          : (b.semiMajorAxisAU ?? (b.radiusKm * 2) / 149597870.7) * 149597870.7;
      return {
        body: b,
        valKm,
        valAU: valKm / 149597870.7,
      };
    });
  }, [bodies, mode]);

  const maxVal = Math.max(...values.map((v) => v.valKm), 1);
  const minVal = Math.min(...values.map((v) => v.valKm));

  const exportPayload = useMemo(
    () => ({
      mode,
      scaleType,
      items: values.map((v) => ({
        id: v.body.id,
        name: v.body.name,
        diameterKm: v.body.radiusKm * 2,
        semiMajorAxisAU: v.body.semiMajorAxisAU ?? null,
        metricKm: v.valKm,
      })),
    }),
    [mode, scaleType, values]
  );

  useEffect(() => {
    onStateChange?.(
      labId,
      'scale',
      `Comparing ${values.map((v) => v.body.name).join(', ')} by ${mode} in ${scaleType} scale`,
      exportPayload
    );
  }, [labId, values, mode, scaleType, exportPayload, onStateChange]);

  const zoomFactor = Math.pow(10, magnificationExp);

  const getBarPercent = (valKm: number): number => {
    if (scaleType === 'linear') {
      const scaled = (valKm / maxVal) * 100 * zoomFactor;
      return clamp(scaled, 1.5, 100);
    }
    const logMin = Math.log10(Math.max(minVal * 0.25, 0.1));
    const logMax = Math.log10(Math.max(maxVal, 10));
    const span = Math.max(logMax - logMin, 1);
    const pct = ((Math.log10(Math.max(valKm, 0.1)) - logMin) / span) * 86 + 10 + magnificationExp * 8;
    return clamp(pct, 4, 100);
  };

  return (
    <LabShell
      title="Cosmic Scale Comparator"
      subtitle={`${values.length} bodies · ${mode === 'diameter' ? 'Diameter' : 'Orbital Distance'}`}
      assumption="Logarithmic view maps orders of magnitude (log₁₀); Linear view preserves true proportional ratios."
      onReset={() => {
        setScaleType('log');
        setMode(initialMode);
        setMagnificationExp(0);
      }}
      exportData={exportPayload}
      testId="lab-scale"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <button
            type="button"
            aria-pressed={scaleType === 'log'}
            onClick={() => setScaleType('log')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              scaleType === 'log'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Logarithmic
          </button>
          <button
            type="button"
            aria-pressed={scaleType === 'linear'}
            onClick={() => setScaleType('linear')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              scaleType === 'linear'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Linear
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <button
            type="button"
            aria-pressed={mode === 'diameter'}
            onClick={() => setMode('diameter')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'diameter'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Diameter
          </button>
          <button
            type="button"
            aria-pressed={mode === 'distance'}
            onClick={() => setMode('distance')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'distance'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Heliocentric Distance
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {values.map(({ body, valKm, valAU }) => {
          const pct = getBarPercent(valKm);
          const ratioToMin = valKm / minVal;
          return (
            <div key={body.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-[var(--m3e-sys-color-on-surface)]">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: body.colorHex }}
                    aria-hidden="true"
                  />
                  <span>{body.name}</span>
                  <span className="font-mono text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">
                    {ratioToMin >= 1.01 ? `${formatSci(ratioToMin, 3)}× smallest` : 'baseline'}
                  </span>
                </div>
                <div className="font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)] shrink-0">
                  {formatSci(valKm)} km
                  {valAU >= 0.05 && (
                    <span className="text-[var(--m3e-sys-color-on-surface-variant)] ml-2">
                      ({valAU.toFixed(2)} AU)
                    </span>
                  )}
                </div>
              </div>
              <div className="h-3 rounded-full bg-[var(--m3e-sys-color-surface-container-low)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: body.colorHex,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <label htmlFor={`${labId}-mag`} className="text-xs font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
          Order-of-magnitude zoom: {magnificationExp >= 0 ? `+${magnificationExp.toFixed(1)}` : magnificationExp.toFixed(1)} dex
        </label>
        <input
          id={`${labId}-mag`}
          type="range"
          min={0}
          max={4}
          step={0.1}
          value={magnificationExp}
          onChange={(e) => setMagnificationExp(Number(e.target.value))}
          className="obs-slider w-full sm:w-56"
        />
      </div>
    </LabShell>
  );
};
