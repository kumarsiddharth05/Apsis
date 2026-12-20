export type ProviderId = 'gemini' | 'groq' | 'openrouter' | 'nvidia' | 'cloudflare';

export interface ProviderModel {
  id: string;
  label: string;
  isCustom?: boolean;
}

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  shortName: string;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  requiresAccountId?: boolean;
  corsAdvisory?: string;
  keyLabel: string;
  keyPlaceholder: string;
  models: ProviderModel[];
}

export interface ProviderCredentialConfig {
  apiKey: string;
  baseUrl?: string;
  accountId?: string;
  customModels: string[];
}

export interface RouterSettings {
  activeProvider: ProviderId;
  activeModel: string;
  providers: Record<ProviderId, ProviderCredentialConfig>;
}

export interface ChatMessagePayload {
  role: 'user' | 'assistant';
  content: string;
}

export interface ActiveSimulationContext {
  id: string;
  type: string;
  summary: string;
}

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onReasoningDelta?: (chunk: string) => void;
  onComplete: () => void;
  onError: (message: string) => void;
}

export const PROVIDER_ROSTER: ProviderMetadata[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    defaultBaseUrl: '/api/chat',
    requiresApiKey: false,
    keyLabel: 'Gemini API Key Override (Optional)',
    keyPlaceholder: 'Uses server GEMINI_API_KEY unless overridden…',
    models: [
      { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    keyLabel: 'Groq API Key',
    keyPlaceholder: 'gsk_...',
    models: [
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    keyLabel: 'OpenRouter API Key',
    keyPlaceholder: 'sk-or-v1-...',
    models: [
      { id: 'nvidia/nemotron-3.5-super-vl:free', label: 'Nemotron 3.5 Super VL (Free)' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'Nemotron 3 Ultra 550B (Free)' },
      { id: 'nvidia/nemotron-3.5-lightning:free', label: 'Nemotron 3.5 Lightning (Free)' },
    ],
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    shortName: 'NVIDIA',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    requiresApiKey: true,
    corsAdvisory:
      'NVIDIA NIM endpoints may restrict direct browser CORS requests. If calls fail to fetch, supply a lightweight Cloudflare Worker CORS proxy URL in Custom Base URL.',
    keyLabel: 'NVIDIA API Key',
    keyPlaceholder: 'nvapi-...',
    models: [
      { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', label: 'Nemotron 3.5 Super VL 120B' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', label: 'Nemotron 3 Ultra 550B' },
      { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', label: 'Nemotron 3.5 Lightning 30B' },
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    shortName: 'Cloudflare',
    defaultBaseUrl: 'https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1',
    requiresApiKey: true,
    requiresAccountId: true,
    corsAdvisory:
      'Cloudflare Workers AI REST endpoints may block direct browser origins. Use a Worker relay or Custom Base URL proxy if browser requests hit CORS.',
    keyLabel: 'Cloudflare API Token',
    keyPlaceholder: 'cf_api_token...',
    models: [
      { id: '@cf/openai/gpt-oss-120b', label: 'GPT-OSS 120B (@cf)' },
      { id: '@cf/openai/gpt-oss-20b', label: 'GPT-OSS 20B (@cf)' },
    ],
  },
];

export const DEFAULT_PROVIDER_ID: ProviderId = 'gemini';
export const DEFAULT_MODEL_ID = 'gemini-3.6-flash';

const STORAGE_KEY_ROUTER = 'apsis_observatory_llm_router_v1';

export function createDefaultRouterSettings(): RouterSettings {
  return {
    activeProvider: DEFAULT_PROVIDER_ID,
    activeModel: DEFAULT_MODEL_ID,
    providers: {
      gemini: { apiKey: '', baseUrl: '', customModels: [] },
      groq: { apiKey: '', baseUrl: '', customModels: [] },
      openrouter: { apiKey: '', baseUrl: '', customModels: [] },
      nvidia: { apiKey: '', baseUrl: '', customModels: [] },
      cloudflare: { apiKey: '', baseUrl: '', accountId: '', customModels: [] },
    },
  };
}

export function loadRouterSettings(): RouterSettings {
  const fallback = createDefaultRouterSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ROUTER);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<RouterSettings>;
    const providers = { ...fallback.providers };
    if (parsed.providers) {
      for (const meta of PROVIDER_ROSTER) {
        const entry = parsed.providers[meta.id];
        if (entry) {
          providers[meta.id] = {
            apiKey: typeof entry.apiKey === 'string' ? entry.apiKey : '',
            baseUrl: typeof entry.baseUrl === 'string' ? entry.baseUrl : '',
            accountId: typeof entry.accountId === 'string' ? entry.accountId : '',
            customModels: Array.isArray(entry.customModels)
              ? entry.customModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
              : [],
          };
        }
      }
    }
    const activeProvider = PROVIDER_ROSTER.some((p) => p.id === parsed.activeProvider)
      ? (parsed.activeProvider as ProviderId)
      : fallback.activeProvider;
    const activeModel =
      typeof parsed.activeModel === 'string' && parsed.activeModel.trim().length > 0
        ? parsed.activeModel
        : getProviderMetadata(activeProvider).models[0].id;
    return { activeProvider, activeModel, providers };
  } catch {
    return fallback;
  }
}

export function saveRouterSettings(settings: RouterSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_ROUTER, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function clearAllProviderKeys(settings: RouterSettings): RouterSettings {
  const cleared: RouterSettings = {
    activeProvider: DEFAULT_PROVIDER_ID,
    activeModel: DEFAULT_MODEL_ID,
    providers: {
      gemini: { ...settings.providers.gemini, apiKey: '', baseUrl: '' },
      groq: { ...settings.providers.groq, apiKey: '', baseUrl: '' },
      openrouter: { ...settings.providers.openrouter, apiKey: '', baseUrl: '' },
      nvidia: { ...settings.providers.nvidia, apiKey: '', baseUrl: '' },
      cloudflare: { ...settings.providers.cloudflare, apiKey: '', accountId: '', baseUrl: '' },
    },
  };
  saveRouterSettings(cleared);
  return cleared;
}

export function getProviderMetadata(id: ProviderId): ProviderMetadata {
  return PROVIDER_ROSTER.find((p) => p.id === id) ?? PROVIDER_ROSTER[0];
}

export function getModelsForProvider(
  id: ProviderId,
  settings: RouterSettings
): ProviderModel[] {
  const meta = getProviderMetadata(id);
  const custom = (settings.providers[id]?.customModels ?? [])
    .filter((cm) => !meta.models.some((m) => m.id === cm))
    .map((cm) => ({ id: cm, label: cm, isCustom: true }));
  return [...meta.models, ...custom];
}

export function isProviderConfigured(
  id: ProviderId,
  settings: RouterSettings,
  serverGeminiConfigured = true
): boolean {
  const cfg = settings.providers[id];
  if (id === 'gemini') {
    return Boolean(cfg?.apiKey?.trim()) || serverGeminiConfigured;
  }
  if (id === 'cloudflare') {
    const hasCustomBase = Boolean(cfg?.baseUrl?.trim());
    return Boolean(cfg?.apiKey?.trim()) && (Boolean(cfg?.accountId?.trim()) || hasCustomBase);
  }
  return Boolean(cfg?.apiKey?.trim());
}

export function resolveProviderBaseUrl(
  id: ProviderId,
  cfg: ProviderCredentialConfig
): string {
  const custom = cfg.baseUrl?.trim().replace(/\/+$/, '');
  if (custom) {
    return custom;
  }
  const meta = getProviderMetadata(id);
  if (id === 'cloudflare') {
    const acct = cfg.accountId?.trim() || '{accountId}';
    return meta.defaultBaseUrl.replace('{accountId}', encodeURIComponent(acct));
  }
  return meta.defaultBaseUrl;
}
