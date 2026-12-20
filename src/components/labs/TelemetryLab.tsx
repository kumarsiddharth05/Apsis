import React, { useEffect, useMemo, useState } from 'react';
import { CELESTIAL_CATALOG, resolveBody } from '../../engine/catalog';
import { computeTelemetry, formatSci } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface TelemetryLabProps {
  labId: string;
  initialBodyId: string;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

const SELECTABLE_BODIES = Object.values(CELESTIAL_CATALOG).sort((a, b) => a.name.localeCompare(b.name));

export const TelemetryLab: React.FC<TelemetryLabProps> = ({ labId, initialBodyId, onStateChange }) => {
  const [bodyId, setBodyId] = useState(initialBodyId);

  const report = useMemo(() => {
    const body = resolveBody(bodyId) ?? CELESTIAL_CATALOG.earth;
    return computeTelemetry(body);
  }, [bodyId]);

  const exportPayload = useMemo(
    () => ({
      id: report.body.id,
      name: report.body.name,
      category: report.body.category,
      massKg: report.body.massKg,
      radiusKm: report.body.radiusKm,
      surfaceGravityMs2: Number(report.surfaceGravityMs2.toFixed(4)),
      escapeVelocityKms: Number(report.escapeVelocityKms.toFixed(3)),
      schwarzschildRadiusKm: report.schwarzschildRadiusKm,
      meanTempK: report.body.meanTempK,
      orbitalPeriodDays: report.computedOrbitalPeriodDays,
    }),
    [report]
  );

  useEffect(() => {
    onStateChange?.(
      labId,
      'telemetry',
      `${report.body.name} (mass=${formatSci(report.massEarthRatios)} M_Earth, r=${formatSci(report.body.radiusKm)} km, g=${formatSci(report.surfaceGravityMs2)} m/s^2)`,
      exportPayload
    );
  }, [labId, report, exportPayload, onStateChange]);

  const metrics: Array<{ label: string; value: string; unit: string; ratio?: string }> = [
    {
      label: 'Mass',
      value: formatSci(report.body.massKg),
      unit: 'kg',
      ratio:
        report.body.category === 'star' || report.body.category === 'black_hole'
          ? `${formatSci(report.massSolarRatios)} M☉`
          : `${formatSci(report.massEarthRatios)} M⊕`,
    },
    {
      label: report.body.category === 'black_hole' ? 'Event Horizon (r_s)' : 'Mean Radius',
      value: formatSci(report.body.radiusKm),
      unit: 'km',
      ratio: `${formatSci(report.radiusEarthRatios)} R⊕`,
    },
    {
      label: 'Surface Gravity',
      value: report.surfaceGravityMs2 > 1e5 ? formatSci(report.surfaceGravityMs2) : report.surfaceGravityMs2.toFixed(2),
      unit: 'm/s²',
      ratio: `${formatSci(report.surfaceGravityG)} g₀`,
    },
    {
      label: 'Escape Velocity',
      value: report.escapeVelocityKms > 1e4 ? formatSci(report.escapeVelocityKms) : report.escapeVelocityKms.toFixed(2),
      unit: 'km/s',
      ratio: `${((report.escapeVelocityKms * 1000) / 299792458).toFixed(4)} c`,
    },
    {
      label: 'Schwarzschild Radius',
      value: formatSci(report.schwarzschildRadiusKm),
      unit: 'km',
      ratio: '2GM / c²',
    },
    {
      label: 'Mean Temperature',
      value: report.body.meanTempK < 0.01 ? formatSci(report.body.meanTempK) : report.body.meanTempK.toFixed(0),
      unit: 'K',
      ratio:
        report.body.meanTempK >= 1
          ? `${(report.body.meanTempK - 273.15).toFixed(0)} °C`
          : 'Hawking T_H',
    },
  ];

  if (report.computedOrbitalPeriodDays !== null) {
    metrics.push({
      label: 'Orbital Period',
      value:
        report.computedOrbitalPeriodDays > 730
          ? (report.computedOrbitalPeriodDays / 365.256).toFixed(2)
          : report.computedOrbitalPeriodDays.toFixed(2),
      unit: report.computedOrbitalPeriodDays > 730 ? 'years' : 'days',
      ratio: report.body.semiMajorAxisAU ? `a = ${report.body.semiMajorAxisAU} AU` : undefined,
    });
  }

  return (
    <LabShell
      title="Physical Telemetry Datasheet"
      subtitle={report.body.name}
      assumption="Values computed deterministically from catalog mass and radius using IAU nominal constants (G, c, M⊕, M☉)."
      onReset={() => setBodyId(initialBodyId)}
      exportData={exportPayload}
      testId="lab-telemetry"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <p className="text-sm text-[var(--m3e-sys-color-on-surface-variant)] max-w-xl">
          {report.body.description}
        </p>
        <div className="shrink-0">
          <label htmlFor={`${labId}-select`} className="sr-only">
            Select celestial body
          </label>
          <select
            id={`${labId}-select`}
            value={report.body.id}
            onChange={(e) => setBodyId(e.target.value)}
            className="px-3.5 py-2 text-xs font-mono rounded-xl bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
          >
            {SELECTABLE_BODIES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.category.replace('_', ' ')})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="p-3.5 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]"
          >
            <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)] mb-1">{m.label}</div>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className="text-lg font-semibold text-[var(--m3e-sys-color-on-surface)]">{m.value}</span>
              <span className="text-xs text-[var(--m3e-sys-color-on-surface-variant)]">{m.unit}</span>
            </div>
            {m.ratio && (
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--m3e-sys-color-primary)]">
                {m.ratio}
              </div>
            )}
          </div>
        ))}
      </div>
    </LabShell>
  );
};
