import 'dotenv/config';
import { registerProviders } from './providers';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { OBSERVATORY_SYSTEM_PROMPT } from './src/services/llm/systemPrompt';

export const DEFAULT_MODEL = 'gemini-3.6-flash';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

function formatApiError(err: unknown, modelId: string): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Verify your key in API Library or Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Wait a moment and retry, or switch models.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model (${modelId}) was unavailable. Try gemini-3.1-flash-lite or another provider.`,
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate observatory response.',
  };
}

interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

interface ActiveSimulationSummary {
  id: string;
  type: string;
  summary: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  registerProviders(app);
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: DEFAULT_MODEL,
      configured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/chat/test', async (req: Request, res: Response) => {
    const { model, apiKeyOverride } = req.body as {
      model?: string;
      apiKeyOverride?: string;
    };
    const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY;
    const requestedModel = model?.trim() || DEFAULT_MODEL;

    if (!apiKey) {
      res.status(400).json({
        ok: false,
        error: 'No GEMINI_API_KEY configured on server and no override key provided.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    try {
      await ai.interactions.create({
        model: requestedModel,
        input: 'Respond with OK.',
        store: false,
      });
      res.json({ ok: true, message: `Connected to Gemini (${requestedModel})` });
    } catch (err) {
      const formatted = formatApiError(err, requestedModel);
      res.status(formatted.status).json({ ok: false, error: formatted.message });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const { model, apiKeyOverride, messages, activeSimulations } = req.body as {
      model?: string;
      apiKeyOverride?: string;
      messages?: ChatTurnInput[];
      activeSimulations?: ActiveSimulationSummary[];
    };

    const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY;
    const requestedModel = model?.trim() || DEFAULT_MODEL;

    if (!apiKey) {
      res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets or enter a Gemini override / external provider key in API Library.',
      });
      return;
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'A non-empty messages array is required.' });
      return;
    }

    const recentMessages = messages.slice(-14);
    const latestUser = recentMessages[recentMessages.length - 1];
    const priorHistory = recentMessages.slice(0, -1);

    const sections: string[] = [];
    if (priorHistory.length > 0) {
      const formattedHistory = priorHistory
        .map((m) => `${m.role === 'user' ? 'User' : 'Apsis'}: ${m.content.slice(0, 3000)}`)
        .join('\n\n');
      sections.push(`<conversation_history>\n${formattedHistory}\n</conversation_history>`);
    }

    if (Array.isArray(activeSimulations) && activeSimulations.length > 0) {
      const simSummary = activeSimulations
        .slice(-8)
        .map((s) => `- [${s.id}] ${s.type}: ${s.summary}`)
        .join('\n');
      sections.push(`<active_simulations>\n${simSummary}\n</active_simulations>`);
    }

    sections.push(`<user_message>\n${latestUser.content}\n</user_message>`);
    const assembledInput = sections.join('\n\n');

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let clientAborted = false;
    res.on('close', () => {
      clientAborted = true;
    });

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    try {
      const stream = await ai.interactions.create({
        model: requestedModel,
        input: assembledInput,
        system_instruction: OBSERVATORY_SYSTEM_PROMPT,
        generation_config: {
          thinking_level: 'medium',
        },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (clientAborted) {
          break;
        }
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
        } else if (
          event.event_type === 'step.delta' &&
          event.delta?.type === 'thought_summary' &&
          event.delta.content &&
          'text' in event.delta.content &&
          typeof event.delta.content.text === 'string' &&
          event.delta.content.text
        ) {
          res.write(`data: ${JSON.stringify({ type: 'reasoning', text: event.delta.content.text })}\n\n`);
        }
      }

      if (!clientAborted) {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
      }
    } catch (err) {
      if (!clientAborted) {
        const formatted = formatApiError(err, requestedModel);
        res.write(`data: ${JSON.stringify({ type: 'error', status: formatted.status, error: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`Apsis Observatory listening on http://localhost:${PORT}`);
  });
}

startServer();
