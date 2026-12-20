import type { Express } from 'express';
import { Writable } from 'node:stream';
import { getProviderMetadata } from './src/services/llm/types';

export function registerProviders(app: Express) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const keys = {
    groq: process.env.GROQ_API_KEY?.trim(),
    cloudflare: account && process.env.CLOUDFLARE_API_TOKEN?.trim(),
  };
  app.get('/api/providers', (_, res) => {
    res.json(Object.keys(keys).filter(id => keys[id as keyof typeof keys]));
  });
  app.post('/api/providers/:id', async (req, res) => {
    const id = req.params.id;
    if (id !== 'groq' && id !== 'cloudflare') {
      res.sendStatus(404);
      return;
    }
    const key = keys[id];
    const provider = getProviderMetadata(id);
    const { model, messages } = req.body ?? {};
    if (!key || !Array.isArray(messages) || !provider.models.some(m => m.id === model)) {
      res.status(400).json({message: 'Check server .env settings and select a supported model.'});
      return;
    }
    const base = provider.defaultBaseUrl.replace('{accountId}', encodeURIComponent(account || ''));
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const upstream = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({model, messages, stream: true, temperature: 0.4}),
        signal: controller.signal,
      });
      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status || 502).json({message: provider.name + ' request failed (' + upstream.status + '). Check credentials, model access and quota.'});
        return;
      }
      res.set({'Content-Type':'text/event-stream', 'Cache-Control':'no-store'});
      await upstream.body.pipeTo(Writable.toWeb(res));
    } catch {
      if (!res.headersSent && !res.destroyed) res.status(502).json({message: 'Cannot reach ' + provider.name});
      else res.destroy();
    }
  });
}
