import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Orbit, CircleDot, Eclipse, ArrowDown,
  ArrowUp,
  Calculator,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Square,
  Sun,
} from 'lucide-react';
import {
  ChatMessage,
  Conversation,
  LabRuntimeState,

  createNewConversation,
  deriveConversationTitle,
  loadActiveConversationId,
  loadConversations,
  loadThemePreference,
  saveActiveConversationId,
  saveConversations,
  saveThemePreference,
  toActiveSimulationContexts,
} from './store/observatoryStore';
import { detectLocalConversionIntent } from './engine/unitIntent';
import {
  RouterSettings,
  getProviderMetadata,
  loadRouterSettings,
  saveRouterSettings,
} from './services/llm/types';
import { fetchServerGeminiStatus, streamWithRouter } from './services/llm/router';
import { Sidebar } from './components/chat/Sidebar';
import { MessageItem } from './components/chat/MessageItem';
import { ChatboxCalculator } from './components/chat/ChatboxCalculator';
import { ModelSwitcher } from './components/llm/ModelSwitcher';
import {
  EFFECTS_SPRING,
  FAST_SPATIAL_SPRING,
  SPATIAL_SPRING,
  syncRootThemeAttributes,
} from './theme/m3eTheme';

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string>(() => loadActiveConversationId(loadConversations()));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadThemePreference());
  const [routerSettings, setRouterSettings] = useState<RouterSettings>(() => loadRouterSettings());
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(true);

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [sendPressed, setSendPressed] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);

  const labStatesRef = useRef<Record<string, LabRuntimeState>>({});
  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0],
    [conversations, activeId]
  );

  const isEmpty = !activeConversation || activeConversation.messages.length === 0;

  useEffect(() => {
    syncRootThemeAttributes(theme);
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    if (!isStreaming) {
      saveConversations(conversations);
      return;
    }
    const save = () => saveConversations(conversations);
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [conversations, isStreaming]);

  useEffect(() => {
    if (activeConversation) {
      saveActiveConversationId(activeConversation.id);
    }
  }, [activeConversation]);

  useEffect(() => {
    saveRouterSettings(routerSettings);
  }, [routerSettings]);

  useEffect(() => {
    fetchServerGeminiStatus().then((status) => {
      setServerGeminiConfigured(status.configured);
    });
  }, []);

  // Reset scroll jump state cleanly when switching to an empty conversation
  useEffect(() => {
    if (isEmpty) {
      nearBottomRef.current = true;
      setShowJumpToBottom(false);
    }
  }, [isEmpty, activeConversation?.id]);

  const handleLabStateChange = useCallback(
    (labId: string, type: string, summary: string, telemetryJson: Record<string, unknown>) => {
      labStatesRef.current[labId] = { id: labId, type, summary, telemetryJson };
    },
    []
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    nearBottomRef.current = true;
    setShowJumpToBottom(false);
  }, []);

  const handleScroll = useCallback(() => {
    if (isEmpty) {
      setShowJumpToBottom(false);
      return;
    }
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 96;
    nearBottomRef.current = near;
    setShowJumpToBottom(!near);
  }, [isEmpty]);

  useEffect(() => {
    if (isStreaming && nearBottomRef.current) {
      const el = scrollContainerRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [conversations, isStreaming]);

  const stopGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamingMsgId(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isStreaming) {
        e.preventDefault();
        stopGeneration();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStreaming, stopGeneration]);

  const runAssistantTurn = useCallback(
    async (convId: string, historyMessages: ChatMessage[]) => {
      const assistantId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const currentMeta = getProviderMetadata(routerSettings.activeProvider);
      const placeholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        reasoning: '',
        modelId: routerSettings.activeModel,
        providerName: currentMeta.shortName,
        createdAt: Date.now(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, messages: [...historyMessages, placeholder], updatedAt: Date.now() }
            : c
        )
      );

      setIsStreaming(true);
      setStreamingMsgId(assistantId);
      nearBottomRef.current = true;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const msgIdSet = new Set(historyMessages.map((m) => m.id));
      const activeSims = toActiveSimulationContexts(labStatesRef.current, msgIdSet);
      const payloadMsgs = historyMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      let content = '';
      let reasoning = '';
      let pending: number | undefined;
      let timeout: number;
      let finished = false;

      function publish(error?: string) {
        window.clearTimeout(pending);
        pending = undefined;
        const snapshot = {
          content: error ? (content ? content + '\n\n[Interrupted: ' + error + ']' : error) : content,
          reasoning,
          isError: Boolean(error && !content),
        };
        setConversations(prev => prev.map(c => c.id !== convId ? c : {
          ...c,
          messages: c.messages.map(m => m.id === assistantId ? { ...m, ...snapshot } : m),
        }));
      }

      function finish(error?: string) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        publish(error || (!content.trim() ? 'No answer received. Retry or switch models.' : undefined));
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsStreaming(false);
          setStreamingMsgId(null);
        }
      }

      function resetTimeout() {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(() => {
          finish('No response for 60 seconds. Retry or switch models.');
          controller.abort();
        }, 60000);
      }

      function append(chunk: string, isReasoning = false) {
        if (finished || !chunk) return;
        if (isReasoning) reasoning += chunk;
        else content += chunk;
        resetTimeout();
        pending ??= window.setTimeout(publish, 40);
      }

      controller.signal.addEventListener('abort', () => finish(content ? undefined : 'Response stopped.'), { once: true });
      resetTimeout();
      try {
        await streamWithRouter(routerSettings, payloadMsgs, activeSims, controller.signal, {
          onReasoningDelta: chunk => append(chunk, true),
          onDelta: chunk => append(chunk),
          onComplete: () => finish(),
          onError: finish,
        });
        finish();
      } catch (error) {
        finish(error instanceof Error ? error.message : 'Request failed. Please retry.');
      }
    },
    [routerSettings]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming || !activeConversation) return;

      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }

      const targetConvId = activeConversation.id;
      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: text,
        createdAt: Date.now(),
      };

      const isFirstMessage = activeConversation.messages.length === 0;
      const updatedTitle = isFirstMessage ? deriveConversationTitle(text) : activeConversation.title;

      const localConversion = detectLocalConversionIntent(text);
      if (localConversion) {
        const instantMsg: ChatMessage = {
          id: `msg-${Date.now() + 1}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: `${localConversion.inputValue} ${localConversion.fromLabel} = ${localConversion.outputValue} ${localConversion.toLabel}`,
          createdAt: Date.now() + 1,
          localConversion: {
            inputValue: localConversion.inputValue,
            fromLabel: localConversion.fromLabel,
            toLabel: localConversion.toLabel,
            outputValue: localConversion.outputValue,
            formulaNote: localConversion.formulaNote,
          },
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  title: updatedTitle,
                  isReference: false,
                  messages: [...c.messages, userMsg, instantMsg],
                  updatedAt: Date.now(),
                }
              : c
          )
        );
        setTimeout(() => scrollToBottom('smooth'), 40);
        return;
      }

      const nextHistory = [...activeConversation.messages, userMsg];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title: updatedTitle,
                isReference: false,
                messages: nextHistory,
                updatedAt: Date.now(),
              }
            : c
        )
      );

      await runAssistantTurn(targetConvId, nextHistory);
    },
    [activeConversation, isStreaming, runAssistantTurn, scrollToBottom]
  );

  const handleEditUserMessage = useCallback(
    async (messageId: string, newText: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const truncated = activeConversation.messages.slice(0, idx);
      const editedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        content: newText,
        createdAt: Date.now(),
      };
      const nextHistory = [...truncated, editedUserMsg];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, messages: nextHistory, updatedAt: Date.now() }
            : c
        )
      );

      await runAssistantTurn(activeConversation.id, nextHistory);
    },
    [activeConversation, isStreaming, runAssistantTurn]
  );

  const handleRegenerateAssistant = useCallback(
    async (assistantMsgId: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0) return;

      const historyBeforeAssistant = activeConversation.messages.slice(0, idx);
      await runAssistantTurn(activeConversation.id, historyBeforeAssistant);
    },
    [activeConversation, isStreaming, runAssistantTurn]
  );

  const handleCreateConversation = useCallback(() => {
    if (isStreaming) stopGeneration();
    const fresh = createNewConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  }, [isStreaming, stopGeneration]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      if (isStreaming && id === activeId) stopGeneration();
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createNewConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeId, isStreaming, stopGeneration]
  );

  const handleRenameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }, []);

  const handleInsertCalculation = useCallback((snippet: string) => {
    setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${snippet}` : snippet));
    setCalcOpen(false);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.style.height = 'auto';
        el.style.height = `${Math.min(180, el.scrollHeight)}px`;
      }
    });
  }, []);

  const composerDock = (
    <motion.div layout transition={SPATIAL_SPRING} className="w-full max-w-3xl mx-auto">
      <div className="composer rounded-[22px] bg-[var(--m3e-sys-color-surface-container-high)] shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-[var(--m3e-sys-color-primary)]/35 overflow-hidden">
        <AnimatePresence initial={false}>
          {calcOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ ...FAST_SPATIAL_SPRING, opacity: EFFECTS_SPRING }}
              className="overflow-hidden"
            >
              <ChatboxCalculator
                onInsertToChat={handleInsertCalculation}
                onClose={() => setCalcOpen(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-end gap-2 py-2 pl-2.5 pr-2"
        >
          <motion.button
            type="button"
            onClick={() => setCalcOpen((o) => !o)}
            aria-label="Astro calculator"
            aria-expanded={calcOpen}
            title="Astro calculator"
            animate={{ borderRadius: calcOpen ? '12px' : '9999px' }}
            transition={FAST_SPATIAL_SPRING}
            className={`w-10 h-10 inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              calcOpen
                ? 'bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)]'
                : 'text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-highest)] hover:text-[var(--m3e-sys-color-on-surface)]'
            }`}
          >
            <Calculator className="w-[18px] h-[18px]" aria-hidden="true" />
          </motion.button>

          <label htmlFor="observatory-composer" className="sr-only">
            Ask anything about space, physics, or orbital mechanics
          </label>
          <textarea
            id="observatory-composer"
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Ask Apsis anything about the universe…"
            className="flex-1 bg-transparent py-2 text-[15px] leading-6 text-[var(--m3e-sys-color-on-surface)] placeholder:text-[var(--m3e-sys-color-on-surface-variant)]/70 focus:outline-none resize-none min-h-[40px] max-h-44"
          />

          {isStreaming ? (
            <motion.button
              type="button"
              onClick={stopGeneration}
              aria-label="Stop response"
              animate={{ borderRadius: '12px' }}
              transition={FAST_SPATIAL_SPRING}
              className="w-10 h-10 inline-flex items-center justify-center bg-[var(--m3e-sys-color-error)] text-[var(--m3e-sys-color-on-error)] hover:brightness-105 cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4 fill-current" aria-hidden="true" />
            </motion.button>
          ) : (
            <motion.button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message"
              onPointerDown={() => setSendPressed(true)}
              onPointerUp={() => setSendPressed(false)}
              onPointerLeave={() => setSendPressed(false)}
              animate={{ borderRadius: sendPressed ? '12px' : '9999px' }}
              whileTap={{ scale: 0.94 }}
              transition={FAST_SPATIAL_SPRING}
              className="w-10 h-10 inline-flex items-center justify-center bg-[var(--m3e-sys-color-primary)] text-[var(--m3e-sys-color-on-primary)] disabled:opacity-90 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              <ArrowUp className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
            </motion.button>
          )}
        </form>
      </div>
    </motion.div>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--m3e-sys-color-surface)] text-[var(--m3e-sys-color-on-surface)]">
      <Sidebar
        conversations={conversations}
        activeId={activeConversation?.id ?? ''}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectConversation={(id) => {
          if (isStreaming) stopGeneration();
          setActiveId(id);
        }}
        onCreateConversation={handleCreateConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Minimal borderless top bar */}
        <header className="h-14 px-4 sm:px-5 flex items-center justify-between gap-4 shrink-0 bg-[var(--m3e-sys-color-surface)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((o) => !o)}
              aria-label={desktopSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              className="hidden md:inline-flex p-2 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <ModelSwitcher
              settings={routerSettings}
              serverGeminiConfigured={serverGeminiConfigured}
              onSelectModel={(providerId, modelId) =>
                setRouterSettings((prev) => ({
                  ...prev,
                  activeProvider: providerId,
                  activeModel: modelId,
                }))
              }
            />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container)] hover:text-[var(--m3e-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable observatory stage */}
        {isEmpty ? (
          <main className="landing">
            <div className="planet-banner" aria-hidden="true" />
            <section className="launch">
              <h1>What are you curious about<span>?</span></h1>
              {composerDock}
              <div className="suggestions">
                <button onClick={() => sendMessage('Explore black holes. What would I experience approaching one?')}><CircleDot/>Explore black holes</button>
                <button onClick={() => sendMessage('Compare Earth, Mars and Venus in size, gravity and atmosphere.')}><Eclipse/>Compare planets</button>
                <button onClick={() => sendMessage('Simulate an orbit around Earth using the interactive orbit lab.')}><Orbit/>Simulate an orbit</button>
              </div>
            </section>
          </main>
        ) : (
          <>
            <main
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="relative flex-1 overflow-y-auto px-4 sm:px-6"
            >
              <div className="max-w-3xl mx-auto pb-8 pt-2">
                {activeConversation.messages.map((msg, index, messages) => (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    question={messages[index - 1]?.content ?? ""}
                    isStreaming={isStreaming && msg.id === streamingMsgId}
                    onEditUserMessage={handleEditUserMessage}
                    onRegenerateAssistant={handleRegenerateAssistant}
                    onLabStateChange={handleLabStateChange}
                  />
                ))}
              </div>

              <AnimatePresence>
                {!isEmpty && showJumpToBottom && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ ...FAST_SPATIAL_SPRING, opacity: EFFECTS_SPRING }}
                    className="sticky bottom-4 flex justify-center pointer-events-none"
                  >
                    <button
                      type="button"
                      onClick={() => scrollToBottom('smooth')}
                      aria-label="Jump to bottom"
                      className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-[var(--m3e-sys-color-surface-container-highest)] text-[var(--m3e-sys-color-on-surface)] shadow-md hover:brightness-105 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-[var(--m3e-sys-color-primary)]" aria-hidden="true" />
                      <span>Jump to bottom</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </main>

            <footer className="px-4 sm:px-6 pb-4 pt-2 bg-[var(--m3e-sys-color-surface)] shrink-0">
              {composerDock}
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
