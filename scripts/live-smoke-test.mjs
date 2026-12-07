import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI, Modality } from '@google/genai';

function loadApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return { key: process.env.GEMINI_API_KEY.trim(), source: 'env:GEMINI_API_KEY' };
  }

  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const candidates = [
    path.join(appData, 'Cortexa', 'secret_key.json'),
    path.join(appData, 'stonic_dsktp', 'secret_key.json'),
  ];

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const token = String(parsed?.apiKey || parsed?.key || parsed?.token || '').trim();
      if (token) {
        return { key: token, source: filePath };
      }
    } catch (err) {
      console.warn(`Failed reading ${filePath}: ${err.message}`);
    }
  }

  return { key: '', source: 'none' };
}

function redactKey(text, key) {
  if (!text) return '';
  let out = String(text);
  if (key && key.length > 8) {
    out = out.split(key).join('[REDACTED_KEY]');
  }
  return out.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
}

async function listModels(apiKey) {
  const models = [];
  let pageToken = '';
  do {
    const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url, {
      headers: { 'x-goog-api-key': apiKey },
    });
    const body = await res.json();
    if (!res.ok) {
      const msg = body?.error?.message || `HTTP ${res.status}`;
      throw new Error(`Models API failed (${res.status}): ${redactKey(msg, apiKey)}`);
    }
    if (Array.isArray(body.models)) models.push(...body.models);
    pageToken = body.nextPageToken || '';
  } while (pageToken);

  return models;
}

async function testLiveModel(apiKey, modelId) {
  const ai = new GoogleGenAI({ apiKey });
  return new Promise((resolve) => {
    let settled = false;
    let session = null;
    let setupDone = false;
    let gotReply = false;
    let replyPreview = '';
    const events = [];

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { session?.close?.(); } catch {}
      resolve({ modelId, ...result, events });
    };

    const timer = setTimeout(() => {
      finish({ ok: false, stage: setupDone ? 'waiting_reply' : 'setup', error: 'Timed out after 12s' });
    }, 12000);

    ai.live.connect({
      model: modelId,
      config: {
        responseModalities: [Modality.AUDIO],
      },
      callbacks: {
        onmessage: (msg) => {
          if (msg.setupComplete && !setupDone) {
            setupDone = true;
            events.push('setupComplete');
            try {
              session.sendClientContent({
                turns: [{ role: 'user', parts: [{ text: 'hello' }] }],
                turnComplete: true,
              });
            } catch (sendErr) {
              finish({ ok: false, stage: 'send', error: redactKey(sendErr?.message || sendErr, apiKey) });
            }
          }
          const parts = msg.serverContent?.modelTurn?.parts || [];
          for (const p of parts) {
            if (p.text) {
              gotReply = true;
              replyPreview += p.text;
            }
            if (p.inlineData?.data) {
              gotReply = true;
              if (!replyPreview) replyPreview = '[audio chunk received]';
            }
          }
          if (msg.serverContent?.outputTranscription?.text) {
            gotReply = true;
            replyPreview += msg.serverContent.outputTranscription.text;
          }
          if (msg.serverContent?.turnComplete && gotReply) {
            finish({ ok: true, stage: 'turnComplete', replyPreview: replyPreview.trim().slice(0, 120) });
          }
        },
        onerror: (err) => {
          const msg = redactKey(err?.message || String(err), apiKey);
          events.push(`onerror:${msg}`);
          finish({ ok: false, stage: setupDone ? 'stream' : 'connect', error: msg });
        },
        onclose: (ev) => {
          const code = ev?.code ?? 'unknown';
          const reason = redactKey(ev?.reason || '', apiKey);
          events.push(`onclose:code=${code}:reason=${reason}`);
          if (!settled) {
            finish({
              ok: false,
              stage: setupDone ? 'stream' : 'setup',
              closeCode: code,
              closeReason: reason || '(empty)',
              error: `WebSocket closed (code=${code}, reason=${reason || 'none'})`,
            });
          }
        },
      },
    }).then((s) => {
      session = s;
      events.push('socket_opened');
    }).catch((err) => {
      finish({ ok: false, stage: 'connect', error: redactKey(err?.message || String(err), apiKey) });
    });
  });
}

async function main() {
  const { key, source } = loadApiKey();
  console.log(`Key source: ${source} (present=${Boolean(key)})`);
  if (!key) {
    console.error('No Gemini API key found in GEMINI_API_KEY or secret_key.json.');
    process.exit(1);
  }

  const allModels = await listModels(key);
  const liveModels = allModels
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('bidiGenerateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''));

  const flashTextModels = allModels
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent') && /flash/i.test(m.name))
    .map((m) => String(m.name || '').replace(/^models\//, ''));

  console.log(`\nTotal models: ${allModels.length}`);
  console.log('Live-capable (bidiGenerateContent):', liveModels);
  console.log('Flash text-capable (generateContent):', flashTextModels.slice(0, 15));

  const candidates = liveModels.length > 0 ? liveModels : ['gemini-3.1-flash-live-preview', 'gemini-3.8-live'];
  console.log('\n--- Testing Live candidates ---');
  for (const modelId of candidates) {
    const res = await testLiveModel(key, modelId);
    console.log(JSON.stringify(res));
  }
}

main().catch((err) => {
  console.error('Smoke test failed:', err.message);
  process.exit(1);
});
