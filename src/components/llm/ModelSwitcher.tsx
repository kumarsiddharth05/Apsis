import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import {
  PROVIDER_ROSTER,
  ProviderId,
  RouterSettings,
  getModelsForProvider,
  getProviderMetadata,
  isProviderConfigured,
} from '../../services/llm/types';
import { EFFECTS_SPRING, FAST_SPATIAL_SPRING } from '../../theme/m3eTheme';

interface ModelSwitcherProps {
  settings: RouterSettings;
  serverGeminiConfigured: boolean;
  onSelectModel: (providerId: ProviderId, modelId: string) => void;
}

export const ModelSwitcher: React.FC<ModelSwitcherProps> = ({
  settings,
  serverGeminiConfigured,
  onSelectModel,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = getProviderMetadata(settings.activeProvider);
  const activeModels = getModelsForProvider(settings.activeProvider, settings);
  const activeModelObj = activeModels.find((m) => m.id === settings.activeModel);

  const [serverProviders, setServerProviders] = React.useState<string[]>([]);
  useEffect(() => {
    fetch('/api/providers').then(r => r.json()).then(setServerProviders).catch(() => setServerProviders([]));
  }, []);

  const availableProviders = useMemo(() => {
    const ready = PROVIDER_ROSTER.filter((p) =>
      serverProviders.includes(p.id) || isProviderConfigured(p.id, settings, serverGeminiConfigured)
    );
    return ready.length > 0 ? ready : [PROVIDER_ROSTER[0]];
  }, [settings, serverGeminiConfigured, serverProviders]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const showProviderHeading = availableProviders.length > 1;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select model, active ${activeModelObj?.label ?? settings.activeModel}`}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface)] transition-colors whitespace-nowrap max-w-[260px] sm:max-w-[340px] cursor-pointer"
      >
        <span className="truncate font-display">
          {activeModelObj?.label ?? settings.activeModel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--m3e-sys-color-on-surface-variant)] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ ...FAST_SPATIAL_SPRING, opacity: EFFECTS_SPRING }}
            role="listbox"
            aria-label="Model selector"
            className="absolute left-0 mt-2 w-[260px] sm:w-[290px] max-h-[65vh] overflow-y-auto rounded-2xl p-1.5 bg-[var(--m3e-sys-color-surface-container-high)] text-[var(--m3e-sys-color-on-surface)] shadow-xl z-50"
          >
            <div className="space-y-1.5">
              {availableProviders.map((provider) => {
                const models = getModelsForProvider(provider.id, settings);

                return (
                  <div key={provider.id} className="space-y-0.5">
                    {showProviderHeading && (
                      <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-[var(--m3e-sys-color-on-surface-variant)]">
                        {provider.name}
                      </div>
                    )}

                    {models.map((m) => {
                      const isSelected =
                        settings.activeProvider === provider.id && settings.activeModel === m.id;
                      return (
                        <button
                          key={`${provider.id}:${m.id}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onSelectModel(provider.id, m.id);
                            setOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)]'
                              : 'hover:bg-[var(--m3e-sys-color-surface-container-highest)] text-[var(--m3e-sys-color-on-surface)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{m.label}</div>
                            <div className="text-[11px] font-mono text-[var(--m3e-sys-color-on-surface-variant)] truncate">
                              {activeMeta.id !== provider.id && showProviderHeading
                                ? `${provider.shortName} · ${m.id}`
                                : m.id}
                            </div>
                          </div>
                          {isSelected && (
                            <Check
                              className="w-4 h-4 text-[var(--m3e-sys-color-primary)] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
