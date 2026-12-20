import React, { useEffect, useMemo, useState } from 'react';
import { SPECTRAL_LINES } from '../../engine/catalog';
import { computeSpectrum } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface SpectrumLabProps {
  labId: string;
  initialZ: number;
  initialLineId: string;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

const LINE_OPTIONS = Object.values(SPECTRAL_LINES);

export const SpectrumLab: React.FC<SpectrumLabProps> = ({
  labId,
  initialZ,
  initialLineId,
  onStateChange,
}) => {
  const [z, setZ] = useState(initialZ);
  const [lineId, setLineId] = useState(initialLineId);

  const lineMeta = SPECTRAL_LINES[lineId] ?? SPECTRAL_LINES.h_alpha;
  const spec = useMemo(() => computeSpectrum(z, lineId), [z, lineId]);

  const exportPayload = useMemo(
    () => ({
      line: lineMeta.label,
      restWavelengthNm: spec.restWavelengthNm,
      redshiftZ: spec.z,
      observedWavelengthNm: Number(spec.observedWavelengthNm.toFixed(2)),
      emBand: spec.emBand,
      relativisticBeta: Number(spec.relativisticBeta.toFixed(4)),
      recessionSpeedKms: Number(spec.recessionSpeedKms.toFixed(1)),
      lowZHubbleDistanceMpc: spec.lowZHubbleDistanceMpc
        ? Number(spec.lowZHubbleDistanceMpc.toFixed(1))
        : null,
    }),
    [lineMeta, spec]
  );

  useEffect(() => {
    onStateChange?.(
      labId,
      'spectrum',
      `${lineMeta.label} at z=${spec.z.toFixed(3)}: λ_obs=${spec.observedWavelengthNm.toFixed(1)} nm (${spec.emBand})`,
      exportPayload
    );
  }, [labId, lineMeta, spec, exportPayload, onStateChange]);

  // Map 100 nm to 4000 nm on log scale for the spectrograph bar
  const mapNmToPct = (nm: number) => {
    const minL = Math.log10(100);
    const maxL = Math.log10(5000);
    const clamped = Math.max(100, Math.min(5000, nm));
    return ((Math.log10(clamped) - minL) / (maxL - minL)) * 100;
  };

  const restPct = mapNmToPct(spec.restWavelengthNm);
  const obsPct = mapNmToPct(spec.observedWavelengthNm);
  const visStartPct = mapNmToPct(380);
  const visEndPct = mapNmToPct(750);

  return (
    <LabShell
      title="Spectroscopy & Redshift Explorer"
      subtitle={`${lineMeta.label} · λ₀ = ${lineMeta.restWavelengthNm} nm`}
      assumption="λ_obs = λ₀(1+z). Velocity uses relativistic Doppler formula; Hubble distance (H₀ = 67.4 km/s/Mpc) applies only in the low-z limit (z ≤ 0.3)."
      onReset={() => {
        setZ(initialZ);
        setLineId(initialLineId);
      }}
      exportData={exportPayload}
      testId="lab-spectrum"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <p className="text-xs text-[var(--m3e-sys-color-on-surface-variant)]">{lineMeta.note}</p>
        <div className="shrink-0">
          <label htmlFor={`${labId}-line`} className="sr-only">
            Select spectral transition line
          </label>
          <select
            id={`${labId}-line`}
            value={lineMeta.id}
            onChange={(e) => setLineId(e.target.value)}
            className="px-3 py-2 text-xs font-mono rounded-xl bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface)] border border-[var(--m3e-sys-color-outline-variant)]/40 focus:outline-none focus:border-[var(--m3e-sys-color-primary)]"
          >
            {LINE_OPTIONS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label} ({l.restWavelengthNm} nm)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Log-wavelength spectrograph bar (100 nm UV -> 5000 nm Mid-IR) */}
      <div className="mb-4">
        <div className="relative h-14 rounded-2xl bg-[#0E1013] overflow-hidden">
          {/* Visible band gradient window */}
          <div
            className="absolute top-0 bottom-0 opacity-75"
            style={{
              left: `${visStartPct}%`,
              width: `${visEndPct - visStartPct}%`,
              background:
                'linear-gradient(90deg, #5B21B6 0%, #2563EB 24%, #10B981 50%, #F59E0B 72%, #DC2626 100%)',
            }}
          />
          {/* Rest line marker */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white/50 border-l border-dashed border-white"
            style={{ left: `${restPct}%` }}
            title={`Rest: ${spec.restWavelengthNm} nm`}
          />
          {/* Shifted observed line marker */}
          <div
            className="absolute top-0 bottom-0 w-1 transition-all duration-75"
            style={{ left: `${obsPct}%`, backgroundColor: 'var(--m3e-sys-color-primary)' }}
            title={`Observed: ${spec.observedWavelengthNm.toFixed(1)} nm`}
          />
          <div className="absolute bottom-1 left-2.5 text-[10px] font-mono text-white/70">UV (100 nm)</div>
          <div
            className="absolute bottom-1 text-[10px] font-mono text-white/90"
            style={{ left: `${visStartPct + 2}%` }}
          >
            Visible
          </div>
          <div className="absolute bottom-1 right-2.5 text-[10px] font-mono text-white/70">IR (5,000 nm)</div>
        </div>
        <div className="flex justify-between mt-1.5 text-[11px] font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
          <span>Dashed: Rest λ₀ ({spec.restWavelengthNm.toFixed(2)} nm)</span>
          <span className="text-[var(--m3e-sys-color-primary)]">
            Observed λ ({spec.observedWavelengthNm.toFixed(2)} nm)
          </span>
        </div>
      </div>

      <div className="mb-4">
        <div className="flex justify-between text-xs mb-1">
          <label htmlFor={`${labId}-z`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
            Redshift / Blueshift (z)
          </label>
          <span className="font-mono tabular-nums text-[var(--m3e-sys-color-primary)]">
            z = {z >= 0 ? `+${z.toFixed(3)}` : z.toFixed(3)}
          </span>
        </div>
        <input
          id={`${labId}-z`}
          type="range"
          min={-0.4}
          max={6.0}
          step={0.01}
          value={z}
          onChange={(e) => setZ(Number(e.target.value))}
          className="obs-slider w-full"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Observed λ</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
            {spec.observedWavelengthNm.toFixed(1)} nm
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Observed Band</div>
          <div className="font-mono text-sm font-semibold text-[var(--m3e-sys-color-primary)]">
            {spec.emBand}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Doppler β (v/c)</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
            {spec.relativisticBeta.toFixed(3)} c
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Low-z Distance</div>
          <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
            {spec.lowZHubbleDistanceMpc !== null
              ? `${spec.lowZHubbleDistanceMpc.toFixed(0)} Mpc`
              : 'Cosmological'}
          </div>
        </div>
      </div>
    </LabShell>
  );
};
