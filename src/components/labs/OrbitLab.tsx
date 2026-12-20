import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { computeOrbitState } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface OrbitLabProps {
  labId: string;
  initialMass: number;
  initialA: number;
  initialE: number;
  bodyLabel: string;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

function solveKeplerEccentricAnomaly(meanAnomaly: number, e: number): number {
  let E = meanAnomaly;
  for (let i = 0; i < 6; i++) {
    const f = E - e * Math.sin(E) - meanAnomaly;
    const fp = 1 - e * Math.cos(E);
    E = E - f / fp;
  }
  return E;
}

export const OrbitLab: React.FC<OrbitLabProps> = ({
  labId,
  initialMass,
  initialA,
  initialE,
  bodyLabel,
  onStateChange,
}) => {
  const [centralMass, setCentralMass] = useState(initialMass);
  const [a, setA] = useState(initialA);
  const [e, setE] = useState(initialE);
  const [playing, setPlaying] = useState(true);
  const [instantReadout, setInstantReadout] = useState(() =>
    computeOrbitState(initialMass, initialA, initialE, 0)
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meanAnomalyRef = useRef(0.4);
  const stateRef = useRef({ centralMass, a, e, playing, bodyLabel });
  stateRef.current = { centralMass, a, e, playing, bodyLabel };

  const baseTelemetry = useMemo(() => computeOrbitState(centralMass, a, e, 0), [centralMass, a, e]);

  useEffect(() => {
    setInstantReadout(computeOrbitState(centralMass, a, e, meanAnomalyRef.current));
    onStateChange?.(
      labId,
      'orbit',
      `${bodyLabel}: M=${centralMass.toFixed(2)} M_sun, a=${a.toFixed(2)} AU, e=${e.toFixed(3)}, T=${baseTelemetry.periodYears.toFixed(2)} yr, v_peri=${baseTelemetry.perihelionSpeedKms.toFixed(2)} km/s`,
      {
        body: bodyLabel,
        centralMassSolar: centralMass,
        semiMajorAxisAU: a,
        eccentricity: e,
        periodDays: Number(baseTelemetry.periodDays.toFixed(2)),
        perihelionAU: Number(baseTelemetry.perihelionAU.toFixed(4)),
        aphelionAU: Number(baseTelemetry.aphelionAU.toFixed(4)),
        perihelionSpeedKms: Number(baseTelemetry.perihelionSpeedKms.toFixed(2)),
        aphelionSpeedKms: Number(baseTelemetry.aphelionSpeedKms.toFixed(2)),
      }
    );
  }, [labId, centralMass, a, e, bodyLabel, baseTelemetry, onStateChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const { centralMass: m, a: semiA, e: ecc, playing: isPlaying, bodyLabel: label } = stateRef.current;
      const orbitMetrics = computeOrbitState(m, semiA, ecc, 0);

      if (isPlaying && !reducedMotion) {
        // Complete ~1 orbit in ~6 seconds for base 1 AU, scaled gently by period
        const angularRate = (2 * Math.PI) / Math.max(2.2, Math.min(18, 6 * Math.sqrt(orbitMetrics.periodYears)));
        meanAnomalyRef.current = (meanAnomalyRef.current + angularRate * dt) % (2 * Math.PI);
      }

      const E = solveKeplerEccentricAnomaly(meanAnomalyRef.current, ecc);
      const trueAnomaly = 2 * Math.atan2(Math.sqrt(1 + ecc) * Math.sin(E / 2), Math.sqrt(1 - ecc) * Math.cos(E / 2));

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        setInstantReadout(computeOrbitState(m, semiA, ecc, trueAnomaly));
      }

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetW = Math.round(rect.width * dpr);
        const targetH = Math.round(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }

      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const isDark = document.documentElement.classList.contains('dark');

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Background matching M3E surface-container-low
      ctx.fillStyle = isDark ? '#13151A' : '#F3EFEA';
      ctx.fillRect(0, 0, w, h);

      const maxSpanAU = Math.max(semiA * (1 + ecc) * 1.28, 1.2);
      const pxPerAU = Math.min(w, h) / (2 * maxSpanAU);

      // Center the ellipse geometrically while keeping focus clearly marked
      const cOffsetPx = semiA * ecc * pxPerAU;
      const centerX = w / 2;
      const centerY = h / 2;
      const focusX = centerX + cOffsetPx;
      const focusY = centerY;

      // Reference AU circles centered on focus
      ctx.strokeStyle = isDark ? 'rgba(142, 151, 164, 0.14)' : 'rgba(87, 95, 107, 0.15)';
      ctx.lineWidth = 1;
      const stepAU = semiA > 5 ? 2 : semiA > 2 ? 1 : 0.5;
      for (let rAU = stepAU; rAU <= maxSpanAU * 1.5; rAU += stepAU) {
        ctx.beginPath();
        ctx.arc(focusX, focusY, rAU * pxPerAU, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Line of apsides
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isDark ? 'rgba(142, 151, 164, 0.28)' : 'rgba(87, 95, 107, 0.3)';
      ctx.beginPath();
      ctx.moveTo(centerX - semiA * pxPerAU - 10, centerY);
      ctx.lineTo(centerX + semiA * pxPerAU + 10, centerY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orbit ellipse
      const rx = semiA * pxPerAU;
      const ry = semiA * Math.sqrt(1 - ecc * ecc) * pxPerAU;
      ctx.strokeStyle = isDark ? '#8AB0C9' : '#3A627D';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Central star at focus (x_f = centerX + cOffsetPx, perihelion on right)
      const starRadius = Math.max(4, Math.min(12, 6 * Math.cbrt(m)));
      ctx.fillStyle = isDark ? '#D4B06A' : '#9E7835';
      ctx.beginPath();
      ctx.arc(focusX, focusY, starRadius, 0, Math.PI * 2);
      ctx.fill();

      // Instantaneous position relative to focus (perihelion at angle 0 -> +x from focus)
      const rInstant = (semiA * (1 - ecc * ecc)) / (1 + ecc * Math.cos(trueAnomaly));
      const bx = focusX + rInstant * pxPerAU * Math.cos(trueAnomaly);
      const by = focusY - rInstant * pxPerAU * Math.sin(trueAnomaly);

      // Radius vector
      ctx.strokeStyle = isDark ? 'rgba(229, 154, 84, 0.45)' : 'rgba(184, 90, 25, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(focusX, focusY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Orbiting body
      ctx.fillStyle = isDark ? '#F2F3F5' : '#18181B';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();

      // Labels
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.fillStyle = isDark ? '#8E97A4' : '#575F6B';
      ctx.fillText('Perihelion', centerX + rx - 58, centerY - 8);
      ctx.fillText('Aphelion', centerX - rx + 6, centerY - 8);
      ctx.fillStyle = isDark ? '#EDEFF2' : '#16191D';
      ctx.fillText(label, bx + 9, by - 6);

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <LabShell
      title="Keplerian Orbit Simulator"
      subtitle={`${bodyLabel} · Vis-Viva Dynamics`}
      assumption="2-body Newtonian Keplerian approximation (m_body ≪ M_central, ignoring relativistic precession and N-body perturbations)."
      onReset={() => {
        setCentralMass(initialMass);
        setA(initialA);
        setE(initialE);
        setPlaying(true);
      }}
      exportData={{
        body: bodyLabel,
        ...instantReadout,
      }}
      testId="lab-orbit"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7">
          <div className="relative rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] overflow-hidden h-[260px]">
            <canvas
              ref={canvasRef}
              data-testid="orbit-canvas"
              className="w-full h-full block"
              aria-label={`Keplerian orbit simulation for ${bodyLabel}`}
            />
            <button
              type="button"
              aria-pressed={!playing}
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause orbital simulation' : 'Play orbital simulation'}
              className={`absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                playing
                  ? 'rounded-full bg-[var(--m3e-sys-color-surface-container-high)] text-[var(--m3e-sys-color-on-surface)] hover:bg-[var(--m3e-sys-color-surface-container-highest)]'
                  : 'rounded-xl bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)]'
              }`}
            >
              {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3.5">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor={`${labId}-mass`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
                Central Mass
              </label>
              <span className="font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)]">
                {centralMass.toFixed(2)} M☉
              </span>
            </div>
            <input
              id={`${labId}-mass`}
              type="range"
              min={0.1}
              max={10}
              step={0.05}
              value={centralMass}
              onChange={(ev) => setCentralMass(Number(ev.target.value))}
              className="obs-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor={`${labId}-a`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
                Semi-Major Axis (a)
              </label>
              <span className="font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)]">
                {a.toFixed(2)} AU
              </span>
            </div>
            <input
              id={`${labId}-a`}
              type="range"
              min={0.2}
              max={10}
              step={0.05}
              value={a}
              onChange={(ev) => setA(Number(ev.target.value))}
              className="obs-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor={`${labId}-e`} className="text-[var(--m3e-sys-color-on-surface-variant)]">
                Eccentricity (e)
              </label>
              <span className="font-mono tabular-nums text-[var(--m3e-sys-color-on-surface)]">
                {e.toFixed(3)}
              </span>
            </div>
            <input
              id={`${labId}-e`}
              type="range"
              min={0}
              max={0.95}
              step={0.005}
              value={e}
              onChange={(ev) => setE(Number(ev.target.value))}
              className="obs-slider w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Instant Speed</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-primary)]">
                {instantReadout.instantSpeedKms.toFixed(2)} <span className="text-[11px] font-normal">km/s</span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Orbital Period</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {baseTelemetry.periodDays < 600
                  ? `${baseTelemetry.periodDays.toFixed(1)} d`
                  : `${baseTelemetry.periodYears.toFixed(2)} yr`}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Perihelion</div>
              <div className="font-mono tabular-nums text-xs text-[var(--m3e-sys-color-on-surface)]">
                {baseTelemetry.perihelionAU.toFixed(3)} AU · {baseTelemetry.perihelionSpeedKms.toFixed(1)} km/s
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Aphelion</div>
              <div className="font-mono tabular-nums text-xs text-[var(--m3e-sys-color-on-surface)]">
                {baseTelemetry.aphelionAU.toFixed(3)} AU · {baseTelemetry.aphelionSpeedKms.toFixed(1)} km/s
              </div>
            </div>
          </div>
        </div>
      </div>
    </LabShell>
  );
};
