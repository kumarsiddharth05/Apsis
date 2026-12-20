import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { CELESTIAL_CATALOG } from '../../engine/catalog';
import { computeHohmannTransfer } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface TransferLabProps {
  labId: string;
  initialFromId: string;
  initialToId: string;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

const TRANSFER_PLANETS = Object.values(CELESTIAL_CATALOG).filter(
  (b) => b.category === 'planet' && b.semiMajorAxisAU && b.parentId === 'sun'
);

export const TransferLab: React.FC<TransferLabProps> = ({
  labId,
  initialFromId,
  initialToId,
  onStateChange,
}) => {
  const [fromId, setFromId] = useState(initialFromId);
  const [toId, setToId] = useState(initialToId);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0.35);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transfer = useMemo(() => computeHohmannTransfer(fromId, toId), [fromId, toId]);

  const animRef = useRef({ transfer, playing, progress: 0.35 });
  animRef.current.transfer = transfer;
  animRef.current.playing = playing;

  const exportPayload = useMemo(
    () => ({
      from: transfer.fromBody.name,
      to: transfer.toBody.name,
      r1AU: transfer.r1AU,
      r2AU: transfer.r2AU,
      deltaV1Kms: Number(transfer.deltaV1Kms.toFixed(3)),
      deltaV2Kms: Number(transfer.deltaV2Kms.toFixed(3)),
      totalDeltaVKms: Number(transfer.totalDeltaVKms.toFixed(3)),
      timeOfFlightDays: Number(transfer.timeOfFlightDays.toFixed(1)),
      phaseAngleDeg: Number(transfer.phaseAngleDeg.toFixed(2)),
      synodicPeriodDays: Number(transfer.synodicPeriodDays.toFixed(1)),
    }),
    [transfer]
  );

  useEffect(() => {
    onStateChange?.(
      labId,
      'transfer',
      `${transfer.fromBody.name}→${transfer.toBody.name}: Δv_total=${transfer.totalDeltaVKms.toFixed(2)} km/s, TOF=${transfer.timeOfFlightDays.toFixed(0)} days, phase=${transfer.phaseAngleDeg.toFixed(1)}°`,
      exportPayload
    );
  }, [labId, transfer, exportPayload, onStateChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();
    let uiSync = 0;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (animRef.current.playing && !reducedMotion) {
        animRef.current.progress = (animRef.current.progress + dt * 0.16) % 1;
        if (now - uiSync > 100) {
          uiSync = now;
          setProgress(animRef.current.progress);
        }
      }

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const tw = Math.round(rect.width * dpr);
        const th = Math.round(rect.height * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
      }

      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const isDark = document.documentElement.classList.contains('dark');
      const tr = animRef.current.transfer;
      const frac = animRef.current.progress;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = isDark ? '#13151A' : '#F3EFEA';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.max(tr.r1AU, tr.r2AU);
      // Compress large outer-planet ratios gently via sqrt scaling while keeping topological accuracy, or true linear if ratio < 3
      const useSqrt = maxR / Math.min(tr.r1AU, tr.r2AU) > 3.2;
      const mapR = (au: number) => {
        const norm = useSqrt ? Math.sqrt(au) / Math.sqrt(maxR) : au / maxR;
        return norm * (Math.min(w, h) * 0.42);
      };

      const r1Px = mapR(tr.r1AU);
      const r2Px = mapR(tr.r2AU);

      // Departure & Arrival circular orbits
      ctx.strokeStyle = isDark ? 'rgba(142, 151, 164, 0.28)' : 'rgba(87, 95, 107, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r1Px, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r2Px, 0, Math.PI * 2);
      ctx.stroke();

      // Transfer ellipse connecting (r1Px, angle 0) to (-r2Px, angle PI) along upper counterclockwise arc
      const aPx = (r1Px + r2Px) / 2;
      const ePx = Math.abs(r2Px - r1Px) / (r1Px + r2Px);

      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = isDark ? '#E59A54' : '#B85A19';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      const arcSteps = 80;
      for (let i = 0; i <= arcSteps; i++) {
        const t = (i / arcSteps) * Math.PI;
        const rArc = (aPx * (1 - ePx * ePx)) / (1 + (tr.isOutbound ? ePx : -ePx) * Math.cos(t));
        const ax = cx + rArc * Math.cos(t);
        const ay = cy - rArc * Math.sin(t);
        if (i === 0) ctx.moveTo(ax, ay);
        else ctx.lineTo(ax, ay);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Sun
      ctx.fillStyle = isDark ? '#E59A54' : '#B85A19';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      // Departure burn marker at angle 0
      const depX = cx + r1Px;
      const depY = cy;
      ctx.strokeStyle = isDark ? '#52B788' : '#16A34A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(depX, depY, 5, 0, Math.PI * 2);
      ctx.stroke();

      // Arrival rendezvous node at angle PI
      const arrX = cx - r2Px;
      const arrY = cy;
      ctx.strokeStyle = isDark ? '#E06C75' : '#DC2626';
      ctx.beginPath();
      ctx.arc(arrX, arrY, 5, 0, Math.PI * 2);
      ctx.stroke();

      // Spacecraft position along half-ellipse (theta from 0 to PI, counterclockwise top arc)
      const theta = frac * Math.PI;
      const rSpacecraft = (aPx * (1 - ePx * ePx)) / (1 + (tr.isOutbound ? ePx : -ePx) * Math.cos(theta));
      const scX = cx + rSpacecraft * Math.cos(theta);
      const scY = cy - rSpacecraft * Math.sin(theta);

      ctx.fillStyle = isDark ? '#EDEFF2' : '#16191D';
      ctx.beginPath();
      ctx.arc(scX, scY, 4, 0, Math.PI * 2);
      ctx.fill();

      // Target planet moving from initial phase angle to PI at frac=1
      const phiRad = (tr.phaseAngleDeg * Math.PI) / 180;
      const targetAngle = phiRad + frac * (Math.PI - phiRad);
      const tpX = cx + r2Px * Math.cos(targetAngle);
      const tpY = cy - r2Px * Math.sin(targetAngle);
      ctx.fillStyle = tr.toBody.colorHex;
      ctx.beginPath();
      ctx.arc(tpX, tpY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Origin planet moving from 0
      const t1Days = tr.fromBody.orbitalPeriodDays ?? 365.25;
      const originAngle = frac * (tr.timeOfFlightDays / t1Days) * Math.PI * 2;
      const opX = cx + r1Px * Math.cos(originAngle);
      const opY = cy - r1Px * Math.sin(originAngle);
      ctx.fillStyle = tr.fromBody.colorHex;
      ctx.beginPath();
      ctx.arc(opX, opY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      const drawLabel = (text: string, lx: number, ly: number, color: string) => {
        ctx.font = '11px "IBM Plex Mono", monospace';
        ctx.lineWidth = 3;
        ctx.strokeStyle = isDark ? '#13151A' : '#F3EFEA';
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle = color;
        ctx.fillText(text, lx, ly);
      };

      const mutedLabel = isDark ? '#9CA3AF' : '#5C5B57';
      const primaryLabel = isDark ? '#F2F3F5' : '#18181B';
      drawLabel(`Δv₁`, depX - 10, depY + 18, mutedLabel);
      drawLabel(`Δv₂`, arrX - 10, arrY + 18, mutedLabel);
      drawLabel(tr.toBody.name, tpX + 9, tpY - 6, primaryLabel);
      drawLabel(tr.fromBody.name, opX + 9, opY - 6, primaryLabel);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <LabShell
      title="Hohmann Transfer Trajectory Simulator"
      subtitle={`${transfer.fromBody.name} → ${transfer.toBody.name}`}
      assumption="2-body heliocentric coplanar circular approximation (excludes planetary escape/capture hyperbolic excess & inclination)."
      onReset={() => {
        setFromId(initialFromId);
        setToId(initialToId);
        animRef.current.progress = 0;
        setProgress(0);
        setPlaying(true);
      }}
      exportData={exportPayload}
      testId="lab-transfer"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7">
          <div className="relative rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] overflow-hidden h-[270px]">
            <canvas
              ref={canvasRef}
              data-testid="transfer-canvas"
              className="w-full h-full block"
              aria-label={`Hohmann transfer trajectory from ${transfer.fromBody.name} to ${transfer.toBody.name}`}
            />
            <button
              type="button"
              aria-pressed={!playing}
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause transfer animation' : 'Play transfer animation'}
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
          <div className="mt-2.5 flex items-center gap-3">
            <label htmlFor={`${labId}-scrub`} className="text-[11px] font-mono text-[var(--m3e-sys-color-on-surface-variant)] whitespace-nowrap">
              Flight phase: {(progress * 100).toFixed(0)}%
            </label>
            <input
              id={`${labId}-scrub`}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={progress}
              onChange={(ev) => {
                const v = Number(ev.target.value);
                setPlaying(false);
                animRef.current.progress = v;
                setProgress(v);
              }}
              className="obs-slider w-full"
            />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor={`${labId}-from`} className="block text-[11px] text-[var(--m3e-sys-color-on-surface-variant)] mb-1">
                Departure Orbit
              </label>
              <select
                id={`${labId}-from`}
                value={transfer.fromBody.id}
                onChange={(ev) => setFromId(ev.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface)] border border-[var(--m3e-sys-color-outline-variant)]/40 focus:outline-none focus:border-[var(--m3e-sys-color-primary)]"
              >
                {TRANSFER_PLANETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.semiMajorAxisAU?.toFixed(2)} AU)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${labId}-to`} className="block text-[11px] text-[var(--m3e-sys-color-on-surface-variant)] mb-1">
                Target Orbit
              </label>
              <select
                id={`${labId}-to`}
                value={transfer.toBody.id}
                onChange={(ev) => setToId(ev.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface)] border border-[var(--m3e-sys-color-outline-variant)]/40 focus:outline-none focus:border-[var(--m3e-sys-color-primary)]"
              >
                {TRANSFER_PLANETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.semiMajorAxisAU?.toFixed(2)} AU)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Departure Δv₁</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {transfer.deltaV1Kms.toFixed(2)} <span className="text-[11px] font-normal">km/s</span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Arrival Δv₂</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {transfer.deltaV2Kms.toFixed(2)} <span className="text-[11px] font-normal">km/s</span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Total Δv Budget</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-primary)]">
                {transfer.totalDeltaVKms.toFixed(2)} <span className="text-[11px] font-normal">km/s</span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Time of Flight</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {transfer.timeOfFlightDays < 700
                  ? `${transfer.timeOfFlightDays.toFixed(0)} d`
                  : `${(transfer.timeOfFlightDays / 365.25).toFixed(1)} yr`}
                <span className="text-[11px] font-normal text-[var(--m3e-sys-color-on-surface-variant)] ml-1">
                  ({transfer.timeOfFlightMonths.toFixed(1)} mo)
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] text-xs font-mono tabular-nums flex justify-between">
            <span className="text-[var(--m3e-sys-color-on-surface-variant)]">
              Phase Angle: <strong className="text-[var(--m3e-sys-color-on-surface)]">{transfer.phaseAngleDeg.toFixed(1)}°</strong>
            </span>
            <span className="text-[var(--m3e-sys-color-on-surface-variant)]">
              Window: <strong className="text-[var(--m3e-sys-color-on-surface)]">{transfer.synodicPeriodDays.toFixed(0)} d</strong>
            </span>
          </div>
        </div>
      </div>
    </LabShell>
  );
};
