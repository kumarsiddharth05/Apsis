import { ActiveSimulationContext } from '../services/gemini';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  modelId?: string;
  providerName?: string;
  createdAt: number;
  isError?: boolean;
  localConversion?: {
    inputValue: number;
    fromLabel: string;
    toLabel: string;
    outputValue: number;
    formulaNote: string;
  };
}

export interface LabRuntimeState {
  id: string;
  type: string;
  summary: string;
  telemetryJson: Record<string, unknown>;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  isReference?: boolean;
  messages: ChatMessage[];
}

export interface StarterPrompt {
  id: string;
  kicker: string;
  title: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'sun-black-hole',
    kicker: 'Gravitation & Compact Objects',
    title: 'Solar Black Hole Thought Experiment',
    prompt: 'What happens if the Sun suddenly turned into a black hole of the same mass?',
  },
  {
    id: 'relativity-99c',
    kicker: 'Special Relativity',
    title: 'Time Dilation at 0.99c',
    prompt: 'How much slower does time move at 99% the speed of light, and what happens to length along the direction of motion?',
  },
  {
    id: 'earth-mars-transfer',
    kicker: 'Orbital Mechanics',
    title: 'Earth-to-Mars Hohmann Trajectory',
    prompt: 'How do we get a spacecraft from Earth to Mars with minimum propellant, and why must we wait for launch windows?',
  },
  {
    id: 'stellar-hr',
    kicker: 'Stellar Astrophysics',
    title: 'Reading the Hertzsprung-Russell Diagram',
    prompt: 'Why do red supergiants like Betelgeuse outshine hot white dwarfs like Sirius B, and where does the Sun sit on the H-R diagram?',
  },
];

export const REFERENCE_CONVERSATIONS: Conversation[] = [
  {
    id: 'ref-black-hole-relativity',
    title: 'Solar Black Hole & Relativistic Time',
    createdAt: 1765800000000,
    updatedAt: 1765800000000,
    isReference: true,
    messages: [
      {
        id: 'ref-1-u1',
        role: 'user',
        content: 'What happens if the Sun suddenly turned into a black hole of the same mass?',
        createdAt: 1765800001000,
      },
      {
        id: 'ref-1-a1',
        role: 'assistant',
        content: `By Birkhoff's theorem in general relativity, any spherically symmetric mass distribution generates the exact same external Schwarzschild spacetime metric outside its surface radius. Consequently, Earth's orbital mechanics at $1.000\\,\\text{AU}$ would remain completely unchanged—it would not be "sucked in."

What changes immediately is radiative equilibrium: replacing a $5{,}772\\,\\text{K}$ photosphere with an event horizon of Schwarzschild radius $r_s = \\frac{2GM_\\odot}{c^2} \\approx 2.953\\,\\text{km}$ eliminates solar irradiance ($1{,}361\\,\\text{W/m}^2$ at $1\\,\\text{AU}$), plunging Earth into radiative cooling within days.

::scale[objects=sun,sun_bh,earth mode=diameter]

::orbit[central_mass=1.0 a=1.0 e=0.017 body=Earth]

::telemetry[body=sun_bh]

If you inspect gravitational time dilation very close to that $2.953\\,\\text{km}$ horizon—or compare it with relativistic cruise speeds—proper time diverges sharply from distant coordinate time:

::relativity[mode=velocity value=0.99]`,
        createdAt: 1765800002000,
      },
    ],
  },
  {
    id: 'ref-mars-spectra-hr',
    title: 'Mars Transfer, Redshift & H-R Diagram',
    createdAt: 1765700000000,
    updatedAt: 1765700000000,
    isReference: true,
    messages: [
      {
        id: 'ref-2-u1',
        role: 'user',
        content: 'Show how a Hohmann transfer reaches Mars, how cosmological redshift shifts spectral lines, and how JWST fits into spaceflight history.',
        createdAt: 1765700001000,
      },
      {
        id: 'ref-2-a1',
        role: 'assistant',
        content: `A minimum-energy Hohmann transfer places a spacecraft onto a heliocentric ellipse tangent to Earth's orbit at perihelion ($1.000\\,\\text{AU}$) and Mars's orbit at aphelion ($1.524\\,\\text{AU}$). Two impulses are required: trans-Mars injection ($\\Delta v_1$) and Mars orbit insertion ($\\Delta v_2$) roughly $8.5$ months later when Mars reaches the rendezvous node.

::transfer[from=earth to=mars]

When observing distant galaxies with infrared telescopes such as JWST, cosmic expansion stretches emitted photons by $\\lambda_{\\text{obs}} = \\lambda_0 (1 + z)$, shifting visible Balmer lines deep into the infrared:

::spectrum[z=0.45 line=h_alpha]

Across the Hertzsprung-Russell diagram, stars organize by surface temperature and intrinsic bolometric luminosity:

::hr_diagram[highlight=sun,betelgeuse,sirius_b,proxima_centauri]

::timeline[scope=spaceflight focus=jwst]

::media[query="JWST Carina Nebula" caption="JWST NIRCam infrared observation of cosmic cliffs in NGC 3324"]`,
        createdAt: 1765700002000,
      },
    ],
  },
];

const STORAGE_KEY_CONVS = 'apsis_observatory_conversations_v1';
const STORAGE_KEY_ACTIVE = 'apsis_observatory_active_id_v1';
const STORAGE_KEY_THEME = 'apsis_observatory_theme_v1';

export function createNewConversation(): Conversation {
  const now = Date.now();
  return {
    id: `conv-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONVS);
    if (!raw) {
      return [createNewConversation(), ...REFERENCE_CONVERSATIONS];
    }
    const parsed = JSON.parse(raw) as Conversation[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createNewConversation(), ...REFERENCE_CONVERSATIONS];
    }
    return parsed;
  } catch {
    return [createNewConversation(), ...REFERENCE_CONVERSATIONS];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_CONVS, JSON.stringify(conversations));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveConversationId(conversations: Conversation[]): string {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const ref = conversations.find((c) => c.id === 'ref-black-hole-relativity');
      if (ref) return ref.id;
    }
    const saved = localStorage.getItem(STORAGE_KEY_ACTIVE);
    if (saved && conversations.some((c) => c.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return conversations[0]?.id ?? createNewConversation().id;
}

export function saveActiveConversationId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE, id);
  } catch {
    // ignore
  }
}

export function loadThemePreference(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveThemePreference(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  } catch {
    // ignore
  }
}

export function deriveConversationTitle(firstPrompt: string): string {
  const clean = firstPrompt.trim().replace(/\s+/g, ' ');
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 40).trim()}…`;
}

export function toActiveSimulationContexts(
  labStates: Record<string, LabRuntimeState>,
  messageIds: Set<string>
): ActiveSimulationContext[] {
  return Object.values(labStates)
    .filter((s) => {
      const prefix = s.id.split('-lab-')[0];
      return messageIds.has(prefix);
    })
    .map((s) => ({
      id: s.id,
      type: s.type,
      summary: s.summary,
    }));
}
