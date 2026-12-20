import { clamp } from '../engine/astroEngine';
import { CELESTIAL_CATALOG, SPECTRAL_LINES, resolveBody } from '../engine/catalog';

export type DirectiveType =
  | 'telemetry'
  | 'scale'
  | 'orbit'
  | 'relativity'
  | 'transfer'
  | 'hr_diagram'
  | 'spectrum'
  | 'timeline'
  | 'media';

export interface TelemetryDirective {
  type: 'telemetry';
  bodyId: string;
}

export interface ScaleDirective {
  type: 'scale';
  objects: string[];
  mode: 'diameter' | 'distance';
}

export interface OrbitDirective {
  type: 'orbit';
  centralMass: number;
  a: number;
  e: number;
  bodyLabel: string;
}

export interface RelativityDirective {
  type: 'relativity';
  mode: 'velocity' | 'gravity';
  value: number;
}

export interface TransferDirective {
  type: 'transfer';
  fromId: string;
  toId: string;
}

export interface HrDiagramDirective {
  type: 'hr_diagram';
  highlight: string[];
}

export interface SpectrumDirective {
  type: 'spectrum';
  z: number;
  lineId: string;
}

export interface TimelineDirective {
  type: 'timeline';
  scope: 'cosmic' | 'spaceflight';
  focus: string;
}

export interface MediaDirective {
  type: 'media';
  query: string;
  caption: string;
}

export type ValidatedDirective =
  | TelemetryDirective
  | ScaleDirective
  | OrbitDirective
  | RelativityDirective
  | TransferDirective
  | HrDiagramDirective
  | SpectrumDirective
  | TimelineDirective
  | MediaDirective;

export type ParsedSegment =
  | { kind: 'markdown'; id: string; content: string; isComplete: boolean }
  | { kind: 'directive'; id: string; raw: string; directive: ValidatedDirective };

const VALID_DIRECTIVE_NAMES = new Set<string>([
  'telemetry',
  'scale',
  'orbit',
  'relativity',
  'transfer',
  'hr_diagram',
  'spectrum',
  'timeline',
  'media',
]);

function parseKeyValues(argStr: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(argStr)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    result[key] = val.trim();
  }
  return result;
}

export function validateDirective(name: string, params: Record<string, string>): ValidatedDirective | null {
  const normalizedName = name.toLowerCase();
  if (!VALID_DIRECTIVE_NAMES.has(normalizedName)) {
    return null;
  }

  switch (normalizedName) {
    case 'telemetry': {
      const resolved = resolveBody(params.body || 'earth') ?? CELESTIAL_CATALOG.earth;
      return { type: 'telemetry', bodyId: resolved.id };
    }

    case 'scale': {
      const rawList = (params.objects || 'earth,jupiter,sun')
        .split(',')
        .map((s) => resolveBody(s.trim())?.id)
        .filter((id): id is string => Boolean(id));
      const unique = Array.from(new Set(rawList));
      const objects = unique.length >= 2 ? unique.slice(0, 6) : ['earth', 'jupiter', 'sun'];
      const mode = params.mode === 'distance' ? 'distance' : 'diameter';
      return { type: 'scale', objects, mode };
    }

    case 'orbit': {
      const centralMass = clamp(Number(params.central_mass ?? 1.0), 0.01, 100);
      const a = clamp(Number(params.a ?? 1.0), 0.05, 50);
      const e = clamp(Number(params.e ?? 0.017), 0, 0.99);
      const bodyLabel = params.body?.slice(0, 32) || 'Orbiting Body';
      return {
        type: 'orbit',
        centralMass: Number.isFinite(centralMass) ? centralMass : 1.0,
        a: Number.isFinite(a) ? a : 1.0,
        e: Number.isFinite(e) ? e : 0.017,
        bodyLabel,
      };
    }

    case 'relativity': {
      const mode = params.mode === 'gravity' ? 'gravity' : 'velocity';
      const rawVal = Number(params.value ?? (mode === 'velocity' ? 0.9 : 3.0));
      const value =
        mode === 'velocity'
          ? clamp(Number.isFinite(rawVal) ? rawVal : 0.9, 0, 0.999999)
          : clamp(Number.isFinite(rawVal) ? rawVal : 3.0, 1.001, 100);
      return { type: 'relativity', mode, value };
    }

    case 'transfer': {
      const fromResolved = resolveBody(params.from || 'earth');
      const toResolved = resolveBody(params.to || 'mars');
      const fromId =
        fromResolved && fromResolved.semiMajorAxisAU && fromResolved.parentId === 'sun'
          ? fromResolved.id
          : 'earth';
      const toId =
        toResolved && toResolved.semiMajorAxisAU && toResolved.parentId === 'sun'
          ? toResolved.id
          : 'mars';
      return {
        type: 'transfer',
        fromId,
        toId: fromId === toId ? (fromId === 'mars' ? 'earth' : 'mars') : toId,
      };
    }

    case 'hr_diagram': {
      const rawStars = (params.highlight || 'sun,betelgeuse,sirius_b,proxima_centauri')
        .split(',')
        .map((s) => resolveBody(s.trim()))
        .filter((b): b is NonNullable<typeof b> => Boolean(b && b.category === 'star' && b.luminosityLsun))
        .map((b) => b.id);
      const highlight = rawStars.length > 0 ? Array.from(new Set(rawStars)) : ['sun', 'betelgeuse', 'sirius_b', 'proxima_centauri'];
      return { type: 'hr_diagram', highlight };
    }

    case 'spectrum': {
      const zVal = Number(params.z ?? 0);
      const z = clamp(Number.isFinite(zVal) ? zVal : 0, -0.9, 12.0);
      const lineKey = (params.line || 'h_alpha').toLowerCase().replace(/-/g, '_');
      const lineId = SPECTRAL_LINES[lineKey] ? lineKey : 'h_alpha';
      return { type: 'spectrum', z, lineId };
    }

    case 'timeline': {
      const scope = params.scope === 'spaceflight' ? 'spaceflight' : 'cosmic';
      const focus = (params.focus || '').toLowerCase();
      return { type: 'timeline', scope, focus };
    }

    case 'media': {
      const query = (params.query || '').trim();
      if (!query) return null;
      const caption = (params.caption || query).trim();
      return { type: 'media', query, caption };
    }

    default:
      return null;
  }
}

export function parseDirectiveLine(line: string): ValidatedDirective | null {
  const trimmed = line.trim();
  const match = trimmed.match(/^::([a-zA-Z_][a-zA-Z0-9_]*)\[(.*)\]$/);
  if (!match) return null;
  const [, name, rawArgs] = match;
  const params = parseKeyValues(rawArgs);
  return validateDirective(name, params);
}

/**
 * Splits a message's markdown stream into stable blocks and validated directive segments.
 * While `isStreaming` is true, any trailing incomplete `::...` line without a closing newline
 * is buffered invisibly so broken syntax never flickers in the UI.
 */
export function parseObservatoryStream(
  rawText: string,
  messageId: string,
  isStreaming: boolean
): ParsedSegment[] {
  let workingText = rawText;

  if (isStreaming) {
    const lastNewline = workingText.lastIndexOf('\n');
    const tail = lastNewline === -1 ? workingText : workingText.slice(lastNewline + 1);
    const trimmedTail = tail.trimStart();
    if (trimmedTail.startsWith(':') || trimmedTail.startsWith('::')) {
      workingText = lastNewline === -1 ? '' : workingText.slice(0, lastNewline + 1);
    }
  }

  const lines = workingText.split('\n');
  const segments: ParsedSegment[] = [];
  let mdBuffer: string[] = [];
  let inCodeFence = false;
  let blockIndex = 0;
  let directiveIndex = 0;

  const flushMarkdown = (isComplete: boolean) => {
    const text = mdBuffer.join('\n').trim();
    mdBuffer = [];
    if (!text) return;
    segments.push({
      kind: 'markdown',
      id: `${messageId}-md-${blockIndex++}`,
      content: text,
      isComplete,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      mdBuffer.push(line);
      continue;
    }

    if (!inCodeFence && trimmed.startsWith('::')) {
      const directive = parseDirectiveLine(trimmed);
      flushMarkdown(true);
      if (directive) {
        segments.push({
          kind: 'directive',
          id: `${messageId}-lab-${directiveIndex++}`,
          raw: trimmed,
          directive,
        });
      }
      // Malformed directives are silently suppressed by design.
      continue;
    }


    mdBuffer.push(line);
  }

  flushMarkdown(!isStreaming);
  return segments;
}
