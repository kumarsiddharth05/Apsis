import React, { useMemo, useState } from 'react';
import { TIMELINE_EVENTS } from '../../engine/catalog';
import { LabShell } from './LabShell';

interface TimelineLabProps {
  labId: string;
  initialScope: 'cosmic' | 'spaceflight';
  initialFocus: string;
}

export const TimelineLab: React.FC<TimelineLabProps> = ({ initialScope, initialFocus }) => {
  const [scope, setScope] = useState<'cosmic' | 'spaceflight'>(initialScope);
  const events = useMemo(() => TIMELINE_EVENTS.filter((ev) => ev.scope === scope), [scope]);

  const initialMatch = useMemo(() => {
    const found = events.find(
      (ev) => ev.id === initialFocus || ev.title.toLowerCase().includes(initialFocus)
    );
    return found?.id ?? events[0]?.id ?? '';
  }, [events, initialFocus]);

  const [selectedId, setSelectedId] = useState<string>(initialMatch);
  const activeEvent = events.find((e) => e.id === selectedId) ?? events[0];

  return (
    <LabShell
      title="Chronological Epoch Timeline"
      subtitle={scope === 'cosmic' ? 'Cosmic History (Planck Era → Present)' : 'Spaceflight Milestones (1957 → JWST)'}
      onReset={() => {
        setScope(initialScope);
        setSelectedId(initialMatch);
      }}
      testId="lab-timeline"
    >
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] w-fit mb-4">
        <button
          type="button"
          onClick={() => {
            setScope('cosmic');
            const first = TIMELINE_EVENTS.find((ev) => ev.scope === 'cosmic');
            if (first) setSelectedId(first.id);
          }}
          className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            scope === 'cosmic'
              ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
              : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
          }`}
        >
          Cosmic Epochs
        </button>
        <button
          type="button"
          onClick={() => {
            setScope('spaceflight');
            const first = TIMELINE_EVENTS.find((ev) => ev.scope === 'spaceflight');
            if (first) setSelectedId(first.id);
          }}
          className={`px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            scope === 'spaceflight'
              ? 'rounded-xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
              : 'rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)]'
          }`}
        >
          Spaceflight Milestones
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        {events.map((ev) => {
          const active = ev.id === activeEvent?.id;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => setSelectedId(ev.id)}
              className={`shrink-0 text-left px-3.5 py-2.5 transition-all cursor-pointer min-w-[148px] max-w-[180px] ${
                active
                  ? 'rounded-2xl bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                  : 'rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] hover:bg-[var(--m3e-sys-color-surface-container-high)]'
              }`}
            >
              <div className="text-[11px] font-mono text-[var(--m3e-sys-color-primary)] truncate">
                {ev.timeLabel}
              </div>
              <div className="text-xs font-medium text-[var(--m3e-sys-color-on-surface)] truncate mt-0.5">
                {ev.title}
              </div>
            </button>
          );
        })}
      </div>

      {activeEvent && (
        <div className="p-4 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
              {activeEvent.title}
            </h4>
            <div className="text-xs font-mono text-[var(--m3e-sys-color-primary)]">
              {activeEvent.timeLabel}
              {activeEvent.metric && (
                <span className="text-[var(--m3e-sys-color-on-surface-variant)]"> · {activeEvent.metric}</span>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-sm text-[var(--m3e-sys-color-on-surface-variant)] leading-relaxed">
            {activeEvent.summary}
          </p>
        </div>
      )}
    </LabShell>
  );
};
