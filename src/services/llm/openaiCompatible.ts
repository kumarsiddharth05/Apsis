import { OBSERVATORY_SYSTEM_PROMPT } from './systemPrompt';
import { ThinkAndSseStreamParser } from './sseStreamParser';
import {
  ActiveSimulationContext,
  ChatMessagePayload,
  ProviderCredentialConfig,
  ProviderId,
  StreamCallbacks,
  getProviderMetadata,
  resolveProviderBaseUrl,
} from './types';

function buildOpenAIMessages(
  messages: ChatMessagePayload[],
  activeSimulations: ActiveSimulationContext[]
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const recent = messages.slice(-14);
  const systemParts = [OBSERVATORY_SYSTEM_PROMPT];
  if (activeSimulations.length > 0) {
    const simSummary = activeSimulations
      .slice(-8)
      .map((s) => `- [${s.id}] ${s.type}: ${s.summary}`)
      .join('\n');
    systemParts.push(`<active_simulations>\n${simSummary}\n</active_simulations>`);
  }

  return [
    { role: 'system', content: systemParts.join('\n\n') },
    ...recent.map((m) => ({
      role: m.role,
      content: m.content.slice(0, 6000),
    })),
  ];
}

function buildProviderHeaders(
  providerId: ProviderId,
  apiKey: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey.trim()}`,
  };
  if (providerId === 'openrouter') {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://apsis-observatory.app';
    headers['HTTP-Referer'] = origin;
    headers['X-Title'] = 'Apsis Observatory';
  }
  return headers;
}

function formatFetchNetworkError(
  err: unknown,
  providerId: ProviderId,
  endpointUrl: string
): string {
  const meta = getProviderMetadata(providerId);
  const message = err instanceof Error ? err.message : String(err);

  if (
    err instanceof TypeError ||
    message.toLowerCase().includes('failed to fetch') ||
    message.toLowerCase().includes('networkerror')
  ) {
    if (providerId === 'nvidia' || providerId === 'cloudflare') {
      return `Unable to reach ${meta.name} (${endpointUrl}) from the browser due to cross-origin restrictions.`;
    }
    return `Network error contacting ${meta.name} (${endpointUrl}).`;
  }
  return message || `Request to ${meta.name} failed.`;
}

export async function streamOpenAICompatibleChat(
  providerId: Exclude<ProviderId, 'gemini'>,
  model: string,
  config: ProviderCredentialConfig,
  messages: ChatMessagePayload[],
  activeSimulations: ActiveSimulationContext[],
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  const meta = getProviderMetadata(providerId);
  const server = !config.apiKey.trim() && (providerId === 'groq' || providerId === 'cloudflare');
  if (!server && !config.apiKey.trim()) {
    callbacks.onError(`${meta.name} is not configured.`);
    return;
  }
  if (!server && providerId === 'cloudflare' && !config.accountId?.trim() && !config.baseUrl?.trim()) {
    callbacks.onError('Cloudflare Workers AI requires an Account ID (or a Custom Base URL proxy).');
    return;
  }

  const baseUrl = resolveProviderBaseUrl(providerId, config);
  const endpoint = server ? `/api/providers/${providerId}` : `${baseUrl}/chat/completions`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: server ? { "Content-Type": "application/json" } : buildProviderHeaders(providerId, config.apiKey),
      body: JSON.stringify({
        model,
        messages: buildOpenAIMessages(messages, activeSimulations),
        stream: true,
        temperature: 0.4,
      }),
      signal,
    });

    if (!response.ok) {
      let detail = `${meta.name} error (${response.status})`;
      try {
        const text = await response.text();
        if (text) {
          const parsed = JSON.parse(text) as {
            error?: { message?: string } | string;
            errors?: Array<{ message?: string }>;
            message?: string;
          };
          const extracted =
            typeof parsed.error === 'string'
              ? parsed.error
              : parsed.error?.message || parsed.errors?.[0]?.message || parsed.message;
          if (extracted) detail = `${meta.shortName}: ${extracted}`;
        }
      } catch {
        // Ignore parse error on non-JSON error body
      }
      callbacks.onError(detail);
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      callbacks.onError(`${meta.name} returned an empty stream.`);
      return;
    }

    const decoder = new TextDecoder();
    const parser = new ThinkAndSseStreamParser();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      const textChunk = decoder.decode(value, { stream: true });
      const parsed = parser.feedSseChunk(textChunk);
      if (parsed.reasoningDelta) {
        callbacks.onReasoningDelta?.(parsed.reasoningDelta);
      }
      if (parsed.contentDelta) {
        callbacks.onDelta(parsed.contentDelta);
      }
      if (parsed.done) {
        const flushed = parser.flush();
        if (flushed.reasoningDelta) callbacks.onReasoningDelta?.(flushed.reasoningDelta);
        if (flushed.contentDelta) callbacks.onDelta(flushed.contentDelta);
        callbacks.onComplete();
        return;
      }
    }

    const tail = parser.flush();
    if (tail.reasoningDelta) callbacks.onReasoningDelta?.(tail.reasoningDelta);
    if (tail.contentDelta) callbacks.onDelta(tail.contentDelta);
    callbacks.onComplete();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onComplete();
      return;
    }
    callbacks.onError(formatFetchNetworkError(err, providerId, endpoint));
  }
}

export async function testOpenAICompatibleConnection(
  providerId: Exclude<ProviderId, 'gemini'>,
  model: string,
  config: ProviderCredentialConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const started = performance.now();
  const meta = getProviderMetadata(providerId);

  const server = !config.apiKey.trim() && (providerId === 'groq' || providerId === 'cloudflare');
  if (!server && !config.apiKey.trim()) {
    return { ok: false, latencyMs: 0, message: `Enter your ${meta.keyLabel} first.` };
  }
  if (!server && providerId === 'cloudflare' && !config.accountId?.trim() && !config.baseUrl?.trim()) {
    return { ok: false, latencyMs: 0, message: 'Cloudflare Account ID is required unless using a custom proxy URL.' };
  }

  const baseUrl = resolveProviderBaseUrl(providerId, config);
  const endpoint = server ? `/api/providers/${providerId}` : `${baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: server ? { "Content-Type": "application/json" } : buildProviderHeaders(providerId, config.apiKey),
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Respond with OK.' }],
        max_tokens: 8,
        stream: true,
      }),
      signal: controller.signal,
    });

    const latencyMs = Math.round(performance.now() - started);
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const text = await response.text();
        const json = JSON.parse(text) as {
          error?: { message?: string } | string;
          errors?: Array<{ message?: string }>;
          message?: string;
        };
        const msg =
          typeof json.error === 'string'
            ? json.error
            : json.error?.message || json.errors?.[0]?.message || json.message;
        if (msg) detail = `${response.status}: ${msg}`;
      } catch {
        // ignore
      }
      return { ok: false, latencyMs, message: detail };
    }

    // Cancel body immediately after verifying stream/headers succeed
    await response.body?.cancel().catch(() => {});
    return {
      ok: true,
      latencyMs,
      message: `Connected to ${meta.shortName} (${model})`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: false,
      latencyMs,
      message: formatFetchNetworkError(err, providerId, endpoint),
    };
  } finally {
    clearTimeout(timer);
  }
}
