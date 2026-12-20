import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { computeGravitationalRelativity, computeSpecialRelativity } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface RelativityLabProps {
  labId: string;
  initialMode: 'velocity' | 'gravity';
  initialValue: number;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

const ClockDial: React.FC<{ label: string; seconds: number; accent?: boolean }> = ({
  label,
  seconds,
  accent,
}) => {
  const angle = ((seconds % 60) / 60) * 360;
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(2).padStart(5, '0');

  return (
    <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
      <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="none"
          className="stroke-[var(--m3e-sys-color-outline-variant)]"
          strokeWidth="2"
        />
        {[0, 90, 180, 270].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <line
              key={deg}
              x1={32 + 23 * Math.sin(rad)}
              y1={32 - 23 * Math.cos(rad)}
              x2={32 + 27 * Math.sin(rad)}
              y2={32 - 27 * Math.cos(rad)}
              className="stroke-[var(--m3e-sys-color-outline)]"
              strokeWidth="1.5"
            />
          );
        })}
        <g transform={`rotate(${angle} 32 32)`}>
          <line
            x1="32"
            y1="32"
            x2="32"
            y2="9"
            stroke={accent ? 'var(--m3e-sys-color-primary)' : 'var(--m3e-sys-color-tertiary)'}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <circle
          cx="32"
          cy="32"
          r="2.5"
          fill={accent ? 'var(--m3e-sys-color-primary)' : 'var(--m3e-sys-color-tertiary)'}
        />
      </svg>
      <div className="min-w-0">
        <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">{label}</div>
        <div className="font-mono tabular-nums text-lg font-semibold text-[var(--m3e-sys-color-on-surface)]">
          {String(mins).padStart(2, '0')}:{secs}
        </div>
      </div>
    </div>
  );
};

export const RelativityLab: React.FC<RelativityLabProps> = ({
  labId,
  initialMode,
  initialValue,
  onStateChange,
}) => {
  const [mode, setMode] = useState<'velocity' | 'gravity'>(initialMode);
  const [beta, setBeta] = useState(initialMode === 'velocity' ? initialValue : 0.9);
  const [radiusRs, setRadiusRs] = useState(initialMode === 'gravity' ? initialValue : 2.5);
  const [running, setRunning] = useState(true);
  const [observerTime, setObserverTime] = useState(0);
  const [properTime, setProperTime] = useState(0);

  const sr = useMemo(() => computeSpecialRelativity(beta), [beta]);
  const gr = useMemo(() => computeGravitationalRelativity(radiusRs), [radiusRs]);

  const properRate = mode === 'velocity' ? sr.properTimeRate : gr.timeDilationFactor;

  const rateRef = useRef({ properRate, running });
  rateRef.current = { properRate, running };

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let accUi = 0;
    let tObs = 0;
    let tProp = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (rateRef.current.running) {
        tObs += dt;
        tProp += dt * rateRef.current.properRate;
        accUi += dt;
        if (accUi >= 0.045) {
          accUi = 0;
          setObserverTime((prev) => prev + 0.045);
          setProperTime((prev) => prev + 0.045 * rateRef.current.properRate);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    // Keep state synced smoothly using elapsed delta
    void tObs;
    void tProp;
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const exportPayload = useMemo(
    () =>
      mode === 'velocity'
        ? {
            mode: 'special_relativity',
            beta: sr.beta,
            speedKms: Number(sr.speedKms.toFixed(1)),
            lorentzGamma: Number(sr.lorentzGamma.toFixed(5)),
            properTimeRate: Number(sr.properTimeRate.toFixed(5)),
            lengthContractionFactor: Number(sr.lengthContractionFactor.toFixed(5)),
          }
        : {
            mode: 'gravitational_schwarzschild',
            radiusInRs: gr.radiusInRs,
            timeDilationFactor: Number(gr.timeDilationFactor.toFixed(5)),
            observerRateRatio: Number(gr.observerRateRatio.toFixed(5)),
            gravitationalRedshiftZ: Number(gr.gravitationalRedshiftZ.toFixed(5)),
          },
    [mode, sr, gr]
  );

  useEffect(() => {
    const summary =
      mode === 'velocity'
        ? `Special Relativity: v=${sr.beta.toFixed(4)}c, gamma=${sr.lorentzGamma.toFixed(3)}, proper_rate=${sr.properTimeRate.toFixed(4)}`
        : `Gravitational Dilation: r=${gr.radiusInRs.toFixed(2)} r_s, dTau/dt=${gr.timeDilationFactor.toFixed(4)}, z_grav=${gr.gravitationalRedshiftZ.toFixed(3)}`;
    onStateChange?.(labId, 'relativity', summary, exportPayload);
  }, [labId, mode, sr, gr, exportPayload, onStateChange]);

  return (
    <LabShell
      title="Relativistic Time Dilation Lab"
      subtitle={mode === 'velocity' ? 'Lorentz Boost (Special Relativity)' : 'Schwarzschild Metric (General Relativity)'}
      assumption={
        mode === 'velocity'
          ? 'Inertial flat Minkowski spacetime; compares coordinate time t against traveler proper time τ = t / γ.'
          : 'Static spherically symmetric non-rotating Schwarzschild metric outside horizon r > r_s.'
      }
      onReset={() => {
        setMode(initialMode);
        setBeta(initialMode === 'velocity' ? initialValue : 0.9);
        setRadiusRs(initialMode === 'gravity' ? initialValue : 2.5);
        setObserverTime(0);
        setProperTime(0);
        setRunning(true);
      }}
      exportData={exportPayload}
      testId="lab-relativity"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <button
            type="button"
            aria-pressed={mode === 'velocity'}
            onClick={() => setMode('velocity')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'velocity'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Velocity (v/c)
          </button>
          <button
            type="button"
            aria-pressed={mode === 'gravity'}
            onClick={() => setMode('gravity')}
            className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'gravity'
                ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            Gravity (r / r_s)
          </button>
        </div>

        <button
          type="button"
          aria-pressed={!running}
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pause clocks' : 'Resume clocks'}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
            running
              ? 'rounded-full bg-[var(--m3e-sys-color-surface-container-high)] text-[var(--m3e-sys-color-on-surface)] hover:bg-[var(--m3e-sys-color-surface-container-highest)]'
              : 'rounded-xl bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)]'
          }`}
        >
          {running ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{running ? 'Pause Clocks' : 'Resume Clocks'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <ClockDial label="Distant Observer Clock (t)" seconds={observerTime} />
        <ClockDial
          label={mode === 'velocity' ? 'Traveler Proper Clock (τ)' : 'Near-Horizon Clock (τ)'}
          seconds={properTime}
          accent
        />
      </div>

      {mode === 'velocity' ? (
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor={`${labId}-beta`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
                Relative Velocity (β = v/c)
              </label>
              <span className="font-mono tabular-nums text-[var(--m3e-sys-color-primary)]">
                {(beta * 100).toFixed(3)}% c ({sr.speedKms.toLocaleString('en-US', { maximumFractionDigits: 0 })} km/s)
              </span>
            </div>
            <input
              id={`${labId}-beta`}
              type="range"
              min={0}
              max={0.9999}
              step={0.0005}
              value={beta}
              onChange={(e) => setBeta(Number(e.target.value))}
              className="obs-slider w-full"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[0.1, 0.5, 0.866, 0.99, 0.999, 0.9999].map((preset) => {
                const isSelected = Math.abs(beta - preset) < 0.0003;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBeta(preset)}
                    className={`px-2.5 py-1 text-[11px] font-mono transition-all cursor-pointer ${
                      isSelected
                        ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                        : 'rounded-full bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-high)] hover:text-[var(--m3e-sys-color-on-surface)]'
                    }`}
                  >
                    {preset}c
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Lorentz Factor (γ)</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {sr.lorentzGamma.toFixed(3)}×
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Clock Rate (dτ/dt)</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-primary)]">
                {(sr.properTimeRate * 100).toFixed(2)}%
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Contracted Length</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {(sr.lengthContractionFactor * 100).toFixed(2)}% L₀
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor={`${labId}-rs`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
                Radial Distance (r / r_s)
              </label>
              <span className="font-mono tabular-nums text-[var(--m3e-sys-color-primary)]">
                {radiusRs.toFixed(3)} r_s
              </span>
            </div>
            <input
              id={`${labId}-rs`}
              type="range"
              min={1.02}
              max={20}
              step={0.02}
              value={radiusRs}
              onChange={(e) => setRadiusRs(Number(e.target.value))}
              className="obs-slider w-full"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Proper Rate (dτ/dt)</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-primary)]">
                {(gr.timeDilationFactor * 100).toFixed(2)}%
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Observer Ratio (dt/dτ)</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {gr.observerRateRatio.toFixed(3)}×
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Grav. Redshift (z)</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[var(--m3e-sys-color-on-surface)]">
                +{gr.gravitationalRedshiftZ.toFixed(3)}
              </div>
            </div>
          </div>
        </div>
      )}
    </LabShell>
  );
};
