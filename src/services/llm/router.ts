import { streamOpenAICompatibleChat, testOpenAICompatibleConnection } from './openaiCompatible';
import {
  ActiveSimulationContext,
  ChatMessagePayload,
  ProviderCredentialConfig,
  ProviderId,
  RouterSettings,
  StreamCallbacks,
} from './types';

async function streamGeminiServerRoute(
  model: string,
  apiKeyOverride: string,
  messages: ChatMessagePayload[],
  activeSimulations: ActiveSimulationContext[],
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        apiKeyOverride: apiKeyOverride.trim() || undefined,
        messages,
        activeSimulations,
      }),
      signal,
    });

    if (!response.ok) {
      let errMsg = `Observatory request failed (${response.status}).`;
      try {
        const json = (await response.json()) as { error?: string };
        if (json.error) errMsg = json.error;
      } catch {
        // ignore
      }
      callbacks.onError(errMsg);
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      callbacks.onError('Streaming response body was unavailable.');
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';

      for (const evt of events) {
        const dataLine = evt.split('\n').find((l) => l.startsWith('data: '));
        if (!dataLine) continue;

        try {
          const payload = JSON.parse(dataLine.slice(6)) as {
            type: 'delta' | 'reasoning' | 'done' | 'error';
            text?: string;
            error?: string;
          };

          if (payload.type === 'reasoning' && payload.text) {
            callbacks.onReasoningDelta?.(payload.text);
          } else if (payload.type === 'delta' && payload.text) {
            callbacks.onDelta(payload.text);
          } else if (payload.type === 'error') {
            callbacks.onError(payload.error || 'Upstream Gemini streaming error.');
            return;
          } else if (payload.type === 'done') {
            callbacks.onComplete();
            return;
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }

    callbacks.onComplete();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onComplete();
      return;
    }
    callbacks.onError(err instanceof Error ? err.message : 'Network error reaching observatory backend.');
  }
}

export async function streamWithRouter(
  settings: RouterSettings,
  messages: ChatMessagePayload[],
  activeSimulations: ActiveSimulationContext[],
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  const { activeProvider, activeModel, providers } = settings;
  const config = providers[activeProvider];

  if (activeProvider === 'gemini') {
    await streamGeminiServerRoute(
      activeModel,
      config?.apiKey ?? '',
      messages,
      activeSimulations,
      signal,
      callbacks
    );
    return;
  }

  await streamOpenAICompatibleChat(
    activeProvider,
    activeModel,
    config,
    messages,
    activeSimulations,
    signal,
    callbacks
  );
}

export async function testProviderConnection(
  providerId: ProviderId,
  model: string,
  config: ProviderCredentialConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  if (providerId === 'gemini') {
    const started = performance.now();
    try {
      const response = await fetch('/api/chat/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          apiKeyOverride: config.apiKey.trim() || undefined,
        }),
      });
      const latencyMs = Math.round(performance.now() - started);
      const data = (await response.json()) as { ok?: boolean; error?: string; message?: string };
      if (!response.ok || !data.ok) {
        return {
          ok: false,
          latencyMs,
          message: data.error || `Gemini test failed (${response.status}).`,
        };
      }
      return {
        ok: true,
        latencyMs,
        message: data.message || `Connected to Gemini (${model})`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - started),
        message: err instanceof Error ? err.message : 'Failed to reach observatory backend.',
      };
    }
  }

  return testOpenAICompatibleConnection(providerId, model, config);
}

export async function fetchServerGeminiStatus(): Promise<{ configured: boolean; defaultModel: string }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { configured: false, defaultModel: 'gemini-3.6-flash' };
    const json = (await res.json()) as { configured?: boolean; model?: string };
    return {
      configured: Boolean(json.configured),
      defaultModel: json.model || 'gemini-3.6-flash',
    };
  } catch {
    return { configured: false, defaultModel: 'gemini-3.6-flash' };
  }
}
