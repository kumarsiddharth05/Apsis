import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Brain, Check, ChevronDown, Copy, Pencil, RefreshCw, X } from 'lucide-react';

import { ChatMessage } from '../../store/observatoryStore';
import { parseObservatoryStream } from '../../parser/directiveParser';
import { MarkdownBlock } from './MarkdownBlock';
import { DirectiveRenderer } from '../labs/DirectiveRenderer';
import { formatSci } from '../../engine/astroEngine';
import { EFFECTS_SPRING, FAST_SPATIAL_SPRING } from '../../theme/m3eTheme';

import { imageTopic } from '../../services/nasaMedia';
import { NasaMediaLab } from '../labs/NasaMediaLab';

interface MessageItemProps {
  question: string;
  message: ChatMessage;
  isStreaming: boolean;
  onEditUserMessage: (messageId: string, newText: string) => void;
  onRegenerateAssistant: (messageId: string) => void;
  onLabStateChange: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

export const MessageItem: React.FC<MessageItemProps> = React.memo(
  ({ message, question, isStreaming, onEditUserMessage, onRegenerateAssistant, onLabStateChange }) => {
    const [copied, setCopied] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [draft, setDraft] = useState(message.content);
    const [thinkingExpanded, setThinkingExpanded] = useState(false);

    const segments = useMemo(
      () =>
        message.role === 'assistant'
          ? parseObservatoryStream(message.content, message.id, isStreaming)
          : [],
      [message.role, message.content, message.id, isStreaming]
    );

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore clipboard denial
      }
    };

    if (message.role === 'user') {
      return (
        <article className="py-3.5 group">
          <div className="flex justify-end">
            <div className="w-full max-w-[660px]">
              {isEditing ? (
                <div className="p-3.5 rounded-3xl bg-[var(--m3e-sys-color-surface-container-high)]">
                  <label htmlFor={`edit-${message.id}`} className="sr-only">
                    Edit inquiry
                  </label>
                  <textarea
                    id={`edit-${message.id}`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={3}
                    className="w-full bg-transparent text-[15px] text-[var(--m3e-sys-color-on-surface)] focus:outline-none resize-y"
                  />
                  <div className="flex justify-end gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(message.content);
                        setIsEditing(false);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full bg-[var(--m3e-sys-color-surface-container)] text-[var(--m3e-sys-color-on-surface-variant)] hover:text-[var(--m3e-sys-color-on-surface)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const clean = draft.trim();
                        if (clean) {
                          setIsEditing(false);
                          onEditUserMessage(message.id, clean);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-medium rounded-full bg-[var(--m3e-sys-color-primary)] text-[var(--m3e-sys-color-on-primary)] cursor-pointer"
                    >
                      <span>Save &amp; Run</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-end">
                  <div className="px-5 py-3 rounded-3xl bg-[var(--m3e-sys-color-surface-container-high)] text-[15px] leading-relaxed text-[var(--m3e-sys-color-on-surface)] whitespace-pre-wrap">
                    {message.content}
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(message.content);
                        setIsEditing(true);
                      }}
                      aria-label="Edit message"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      aria-label="Copy prompt"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </article>
      );
    }

    const hasMedia = segments.some(s => s.kind === 'directive' && s.directive.type === 'media')
      || /!\[[^\]]*\]\(https:\/\//i.test(message.content);
    const topic = hasMedia ? undefined : imageTopic(question);
    const hasReasoning = Boolean(message.reasoning && message.reasoning.trim().length > 0);

    return (
      <article className="py-5 group">
        <div className="mb-2 text-xs font-display font-medium text-[var(--m3e-sys-color-primary)]">
          Apsis
        </div>

        {hasReasoning && (
          <div className="mb-3">
            <button
              type="button"
              aria-expanded={thinkingExpanded}
              onClick={() => setThinkingExpanded((e) => !e)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--m3e-sys-color-surface-container)] hover:bg-[var(--m3e-sys-color-surface-container-high)] text-[var(--m3e-sys-color-on-surface-variant)] transition-colors cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
              <span>{isStreaming && !message.content ? 'Thinking…' : 'Thinking'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  thinkingExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence initial={false}>
              {thinkingExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ ...FAST_SPATIAL_SPRING, opacity: EFFECTS_SPRING }}
                  className="overflow-hidden"
                >
                  <div
                    data-testid="thinking-disclosure"
                    className="mt-2 p-4 rounded-2xl bg-[var(--m3e-sys-color-surface-container-low)] text-xs font-mono leading-relaxed text-[var(--m3e-sys-color-on-surface-variant)] whitespace-pre-wrap max-h-64 overflow-y-auto"
                  >
                    {message.reasoning}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {message.localConversion ? (
          <div
            data-testid="instant-conversion-card"
            className="p-5 rounded-3xl bg-[var(--m3e-sys-color-surface-container)]"
          >
            <div className="text-xs text-[var(--m3e-sys-color-on-surface-variant)] mb-1">
              {formatSci(message.localConversion.inputValue, 6)} {message.localConversion.fromLabel} equals
            </div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[var(--m3e-sys-color-on-surface)]">
              {formatSci(message.localConversion.outputValue, 6)}{' '}
              <span className="text-sm font-normal text-[var(--m3e-sys-color-primary)]">
                {message.localConversion.toLabel}
              </span>
            </div>
            <div className="mt-2 text-xs font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
              {message.localConversion.formulaNote}
            </div>
          </div>
        ) : message.isError ? (
          <div
            role="alert"
            className="p-4 rounded-3xl bg-[var(--m3e-sys-color-error-container)] text-sm text-[var(--m3e-sys-color-on-error-container)] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{message.content}</span>
            <button
              type="button"
              onClick={() => onRegenerateAssistant(message.id)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-full bg-[var(--m3e-sys-color-error)] text-[var(--m3e-sys-color-on-error)] hover:brightness-105 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div>
            {isStreaming && (
              <div className="mb-3 max-w-xs space-y-1.5">
                <div role="progressbar" aria-label="Generating response" className="h-0.5 rounded-full bg-[#fe4a23] motion-safe:animate-pulse" />
                {segments.length === 0 && (
                  <div className="text-xs font-mono text-[var(--m3e-sys-color-on-surface-variant)]">
                    Synthesizing response…
                  </div>
                )}
              </div>
            )}
            {topic && <NasaMediaLab key={topic} query={topic} caption="" />}
            {segments.map((seg) =>
              seg.kind === 'markdown' ? (
                <MarkdownBlock key={seg.id} content={seg.content} />
              ) : (
                <DirectiveRenderer
                  key={seg.id}
                  labId={seg.id}
                  directive={seg.directive}
                  onStateChange={onLabStateChange}
                />
              )
            )}
          </div>
        )}

        {!isStreaming && !message.isError && message.content && (
          <div className="flex items-center gap-1.5 mt-3 pt-1 text-xs text-[var(--m3e-sys-color-on-surface-variant)] opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy response"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            {!message.localConversion && (
              <button
                type="button"
                onClick={() => onRegenerateAssistant(message.id)}
                aria-label="Regenerate response"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  }
);

MessageItem.displayName = 'MessageItem';
