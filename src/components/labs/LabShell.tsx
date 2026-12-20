import React, { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';

interface LabShellProps {
  title: string;
  subtitle?: string;
  assumption?: string;
  onReset?: () => void;
  exportData?: Record<string, unknown>;
  testId?: string;
  children: React.ReactNode;
}

export const LabShell: React.FC<LabShellProps> = ({
  title,
  subtitle,
  assumption,
  onReset,
  exportData,
  testId,
  children,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    if (!exportData) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportData, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section
      data-testid={testId}
      className="my-5 rounded-3xl bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface)] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[var(--m3e-sys-color-surface-container-high)]/65">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--m3e-sys-color-on-surface)]">
            <span className="font-display text-[13px] font-semibold tracking-tight">{title}</span>
            {subtitle && (
              <>
                <span aria-hidden="true" className="text-[var(--m3e-sys-color-on-surface-variant)]">·</span>
                <span className="text-[var(--m3e-sys-color-on-surface-variant)] truncate">{subtitle}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              aria-label={`Reset ${title}`}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-highest)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          {exportData && (
            <button
              type="button"
              onClick={handleCopyJson}
              aria-label={`Export ${title} telemetry JSON`}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-highest)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
                  <span className="text-[var(--m3e-sys-color-primary)]">Copied JSON</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export JSON</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="p-5">{children}</div>
    </section>
  );
};
