import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, KeyRound, X } from 'lucide-react';
import {
  PROVIDER_ROSTER,
  RouterSettings,
  saveRouterSettings,
} from '../../services/llm/types';
import { EFFECTS_SPRING, FAST_SPATIAL_SPRING } from '../../theme/m3eTheme';

interface ApiLibraryModalProps {
  settings: RouterSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<RouterSettings>>;
  onClose: () => void;
}

export const ApiLibraryModal: React.FC<ApiLibraryModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
}) => {
  const [draft, setDraft] = useState<RouterSettings>(settings);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = () => {
    onUpdateSettings(draft);
    saveRouterSettings(draft);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="API Library & Providers"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={FAST_SPATIAL_SPRING}
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface)] shadow-2xl p-6"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold tracking-tight">API Library &amp; Providers</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API library"
            className="p-2 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-high)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-[var(--m3e-sys-color-on-surface-variant)] mb-6">
          Leave keys blank to use Gemini, Groq and Cloudflare credentials from the server .env file. Browser keys override server settings.
        </p>

        <div className="space-y-6">
          {PROVIDER_ROSTER.map((provider) => {
            const config = draft.providers[provider.id] ?? { apiKey: '', baseUrl: '', accountId: '' };

            return (
              <div
                key={provider.id}
                className="p-4 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-semibold text-[var(--m3e-sys-color-on-surface)]">
                    {provider.name}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
                    {provider.shortName}
                  </span>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
                    {provider.keyLabel}
                  </label>
                  <input
                    type="password"
                    placeholder={provider.keyPlaceholder}
                    value={config.apiKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        providers: {
                          ...prev.providers,
                          [provider.id]: { ...config, apiKey: val },
                        },
                      }));
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--m3e-sys-color-surface)] text-xs font-mono text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
                  />
                </div>

                {provider.id === 'cloudflare' && (
                  <div className="space-y-2">
                    <label className="block text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
                      Cloudflare Account ID
                    </label>
                    <input
                      type="text"
                      placeholder="Account ID..."
                      value={config.accountId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            [provider.id]: { ...config, accountId: val },
                          },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--m3e-sys-color-surface)] text-xs font-mono text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
                    />
                  </div>
                )}

                {provider.id !== 'gemini' && (
                  <div className="space-y-2">
                    <label className="block text-xs text-[var(--m3e-sys-color-on-surface-variant)]">
                      Custom Base URL / Proxy (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder={provider.defaultBaseUrl}
                      value={config.baseUrl ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            [provider.id]: { ...config, baseUrl: val },
                          },
                        }));
                      }}
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--m3e-sys-color-surface)] text-xs font-mono text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2.5 mt-6 pt-4 border-t border-[var(--m3e-sys-color-outline-variant)]/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-full bg-[var(--m3e-sys-color-surface-container-high)] text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium rounded-full bg-[var(--m3e-sys-color-primary)] text-[var(--m3e-sys-color-on-primary)] hover:brightness-105 transition-all cursor-pointer"
          >
            {saved ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
