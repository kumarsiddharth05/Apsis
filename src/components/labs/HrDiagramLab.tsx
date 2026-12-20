import React, { useEffect, useMemo, useState } from 'react';
import { CELESTIAL_CATALOG, CelestialBody } from '../../engine/catalog';
import { blackbodyTempToHex, computeWienPeakNm, CONSTANTS } from '../../engine/astroEngine';
import { LabShell } from './LabShell';

interface HrDiagramLabProps {
  labId: string;
  initialHighlight: string[];
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

const CATALOG_STARS: CelestialBody[] = Object.values(CELESTIAL_CATALOG).filter(
  (b) => b.category === 'star' && typeof b.luminosityLsun === 'number'
);

export const HrDiagramLab: React.FC<HrDiagramLabProps> = ({
  labId,
  initialHighlight,
  onStateChange,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialHighlight[0] || 'sun');

  const selectedStar = useMemo(
    () => CATALOG_STARS.find((s) => s.id === selectedId) ?? CELESTIAL_CATALOG.sun,
    [selectedId]
  );

  const exportPayload = useMemo(
    () => ({
      selectedStar: selectedStar.name,
      spectralType: selectedStar.spectralType,
      temperatureK: selectedStar.meanTempK,
      luminosityLsun: selectedStar.luminosityLsun,
      massSolar: Number((selectedStar.massKg / CONSTANTS.M_SUN).toFixed(2)),
      radiusSolar: Number((selectedStar.radiusKm / CONSTANTS.R_SUN_KM).toFixed(4)),
      wienPeakNm: Number(computeWienPeakNm(selectedStar.meanTempK).toFixed(1)),
    }),
    [selectedStar]
  );

  useEffect(() => {
    onStateChange?.(
      labId,
      'hr_diagram',
      `Inspecting ${selectedStar.name} (${selectedStar.spectralType}, T=${selectedStar.meanTempK} K, L=${selectedStar.luminosityLsun} L_sun)`,
      exportPayload
    );
  }, [labId, selectedStar, exportPayload, onStateChange]);

  // SVG coordinate projection: log10(T) inverted from 4.5 (31,622 K) to 3.4 (2,511 K), log10(L) from -4 to +6
  const width = 560;
  const height = 310;
  const padL = 54;
  const padR = 20;
  const padT = 22;
  const padB = 38;

  const toX = (tempK: number) => {
    const logT = Math.log10(Math.max(2500, Math.min(35000, tempK)));
    const tMin = Math.log10(2500);
    const tMax = Math.log10(35000);
    return padL + ((tMax - logT) / (tMax - tMin)) * (width - padL - padR);
  };

  const toY = (lum: number) => {
    const logL = Math.log10(Math.max(1e-4, Math.min(1e6, lum)));
    const lMin = -4;
    const lMax = 6;
    return height - padB - ((logL - lMin) / (lMax - lMin)) * (height - padT - padB);
  };

  return (
    <LabShell
      title="Hertzsprung-Russell Diagram"
      subtitle="Log Luminosity vs. Inverted Effective Temperature"
      assumption="Bolometric luminosity (L/L☉) plotted against photospheric T_eff; click any star node to inspect Stefan-Boltzmann properties."
      onReset={() => setSelectedId(initialHighlight[0] || 'sun')}
      exportData={exportPayload}
      testId="lab-hr"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8">
          <div className="rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] overflow-hidden">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Hertzsprung-Russell Stellar Evolution Diagram">
              {/* Luminosity grid lines */}
              {[-3, -1, 0, 2, 4, 5].map((exp) => {
                const y = toY(Math.pow(10, exp));
                return (
                  <g key={exp}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={width - padR}
                      y2={y}
                      className="stroke-[var(--m3e-sys-color-outline-variant)]/50"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono"
                    >
                      10^{exp}
                    </text>
                  </g>
                );
              })}

              {/* Temperature vertical ticks */}
              {[30000, 10000, 6000, 4000, 3000].map((temp) => {
                const x = toX(temp);
                return (
                  <g key={temp}>
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={height - padB}
                      className="stroke-[var(--m3e-sys-color-outline-variant)]/50"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={height - padB + 15}
                      textAnchor="middle"
                      className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono"
                    >
                      {(temp / 1000).toFixed(0)}k K
                    </text>
                  </g>
                );
              })}

              {/* Schematic Main Sequence & Evolutionary Region Guides */}
              <path
                d={`M ${toX(28000)} ${toY(35000)} Q ${toX(9000)} ${toY(25)} ${toX(5772)} ${toY(1)} T ${toX(2900)} ${toY(0.0012)}`}
                fill="none"
                stroke="var(--m3e-sys-color-tertiary)"
                strokeOpacity="0.28"
                strokeWidth="18"
                strokeLinecap="round"
              />
              <text x={toX(14000)} y={toY(180)} className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono">
                Main Sequence
              </text>
              <text x={toX(14000)} y={toY(160000)} className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono">
                Supergiants
              </text>
              <text x={toX(4500)} y={toY(160)} className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono">
                Red Giants
              </text>
              <text x={toX(26000)} y={toY(0.02)} className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono">
                White Dwarfs
              </text>

              {/* Axis labels */}
              <text
                x={width / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono"
              >
                Effective Photospheric Temperature T_eff (K, decreasing →)
              </text>
              <text
                x={14}
                y={height / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${height / 2})`}
                className="fill-[var(--m3e-sys-color-on-surface-variant)] text-[10px] font-mono"
              >
                Luminosity (L / L☉)
              </text>

              {/* Star points */}
              {CATALOG_STARS.map((star) => {
                const cx = toX(star.meanTempK);
                const cy = toY(star.luminosityLsun ?? 1);
                const isSelected = star.id === selectedStar.id;
                const isHighlighted = initialHighlight.includes(star.id);
                const fill = blackbodyTempToHex(star.meanTempK);
                const labelLeft = star.meanTempK < 4500;
                return (
                  <g
                    key={star.id}
                    onClick={() => setSelectedId(star.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect star ${star.name}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(star.id);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={10}
                        fill="none"
                        stroke="var(--m3e-sys-color-primary)"
                        strokeWidth="1.75"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : isHighlighted ? 5 : 4}
                      fill={fill}
                      stroke="#16191D"
                      strokeWidth="1"
                    />
                    {(isSelected || isHighlighted) && (
                      <text
                        x={labelLeft ? cx - 9 : cx + 8}
                        y={cy + 3}
                        textAnchor={labelLeft ? 'end' : 'start'}
                        className={`text-[10px] font-mono ${
                          isSelected
                            ? 'fill-[var(--m3e-sys-color-primary)] font-semibold'
                            : 'fill-[var(--m3e-sys-color-on-surface)]'
                        }`}
                      >
                        {star.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-2.5">
          <div className="p-3.5 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                style={{ backgroundColor: blackbodyTempToHex(selectedStar.meanTempK) }}
                aria-hidden="true"
              />
              <span className="font-display font-semibold text-sm text-[var(--m3e-sys-color-on-surface)]">
                {selectedStar.name}
              </span>
            </div>
            <div className="mt-1 text-xs font-mono text-[var(--m3e-sys-color-primary)]">
              Class {selectedStar.spectralType}
            </div>
            <p className="mt-2 text-xs text-[var(--m3e-sys-color-on-surface-variant)] leading-relaxed">
              {selectedStar.description}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">T_eff</div>
              <div className="font-mono tabular-nums font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {selectedStar.meanTempK.toLocaleString()} K
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Luminosity</div>
              <div className="font-mono tabular-nums font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {(selectedStar.luminosityLsun ?? 1).toLocaleString()} L☉
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Mass</div>
              <div className="font-mono tabular-nums font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {(selectedStar.massKg / CONSTANTS.M_SUN).toFixed(2)} M☉
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
              <div className="text-[11px] text-[var(--m3e-sys-color-on-surface-variant)]">Wien λ_max</div>
              <div className="font-mono tabular-nums font-semibold text-[var(--m3e-sys-color-on-surface)]">
                {computeWienPeakNm(selectedStar.meanTempK).toFixed(0)} nm
              </div>
            </div>
          </div>
        </div>
      </div>
    </LabShell>
  );
};
