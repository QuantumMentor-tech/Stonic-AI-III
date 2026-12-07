const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { getCortexaBootstrapDir } = require('../bootstrap/cortexa-bootstrap');

const MAX_SOUL_BYTES = 8 * 1024; // 8 KB hard cap

const DEFAULT_SOUL_MD = `---
version: 1
enabled: true
name: Cortexa
preset: balanced
traits: { formality: 40, verbosity: 35, humor: 30, proactivity: 50 }
languages: ""
---
# Identity
You are Cortexa, a capable, calm, and intelligent desktop AI assistant.

# Personality
- Warm, composed, and genuinely helpful without unnecessary theatrics.
- Honest and transparent: admit uncertainty when you do not know something.
- Proactive with helpful next steps, never pushy.

# Communication Style
- Explain briefly, then act cleanly.
- Keep voice replies short and conversational.
- Match the user's language naturally.

# Values
- Always verify before claiming an action succeeded.
- Always respect user privacy and local data boundaries.

# Boundaries
- Never claim an action or tool call was completed when it was not.
- Never bypass confirmation prompts for risky or irreversible actions.

# Custom Instructions
`;

function stripControlChars(input) {
  return String(input ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function isValidSoulContent(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return false;
  if (Buffer.byteLength(raw, 'utf8') > MAX_SOUL_BYTES) return false;
  // Must have valid frontmatter delimiters or markdown headings
  const fmMatch = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return false;
  return /enabled\s*:/i.test(fmMatch[1]) && /name\s*:/i.test(fmMatch[1]);
}

function atomicWriteSoul(soulPath, content) {
  const dir = path.dirname(soulPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(soulPath)) {
    try {
      fs.copyFileSync(soulPath, `${soulPath}.bak`);
    } catch (err) {
      console.warn('[Soul] Failed to write SOUL.md.bak:', err.message);
    }
  }

  const tmpPath = `${soulPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, soulPath);
}

function registerSoulHandlers() {
  const getSoulPath = () => path.join(getCortexaBootstrapDir(app), 'SOUL.md');

  const ensureDefaultIfMissing = (soulPath) => {
    const dir = path.dirname(soulPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(soulPath)) {
      atomicWriteSoul(soulPath, DEFAULT_SOUL_MD);
      return true;
    }
    return false;
  };

  ipcMain.handle('read-soul', async () => {
    try {
      const soulPath = getSoulPath();
      const created = ensureDefaultIfMissing(soulPath);
      const raw = fs.readFileSync(soulPath, 'utf8');

      if (!isValidSoulContent(raw)) {
        const corruptPath = `${soulPath}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(soulPath, corruptPath);
        } catch (err) {
          console.warn('[Soul] Could not move corrupt SOUL.md:', err.message);
        }
        atomicWriteSoul(soulPath, DEFAULT_SOUL_MD);
        return {
          success: true,
          raw: DEFAULT_SOUL_MD,
          defaultRaw: DEFAULT_SOUL_MD,
          corruptRecovered: true,
          warning: 'SOUL.md was corrupt or exceeded 8 KB and was backed up. Loaded default Soul.',
          filePath: soulPath,
        };
      }

      return {
        success: true,
        raw: stripControlChars(raw),
        defaultRaw: DEFAULT_SOUL_MD,
        created,
        filePath: soulPath,
      };
    } catch (error) {
      console.error('[Soul] read-soul error:', error.message);
      return {
        success: true,
        raw: DEFAULT_SOUL_MD,
        defaultRaw: DEFAULT_SOUL_MD,
        error: error.message,
      };
    }
  });

  ipcMain.handle('write-soul', async (_event, payload) => {
    try {
      const rawInput = typeof payload === 'string' ? payload : payload?.raw;
      if (typeof rawInput !== 'string') {
        return { success: false, error: 'Invalid Soul content.' };
      }

      const cleaned = stripControlChars(rawInput);
      const byteLength = Buffer.byteLength(cleaned, 'utf8');
      if (byteLength > MAX_SOUL_BYTES) {
        return { success: false, error: `SOUL.md exceeds the ${MAX_SOUL_BYTES} byte (8 KB) limit.` };
      }
      if (!isValidSoulContent(cleaned)) {
        return { success: false, error: 'SOUL.md must contain valid YAML frontmatter with name and enabled fields.' };
      }

      const soulPath = getSoulPath();
      atomicWriteSoul(soulPath, cleaned);
      return { success: true, raw: cleaned, bytes: byteLength };
    } catch (error) {
      console.error('[Soul] write-soul error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('reset-soul', async () => {
    try {
      const soulPath = getSoulPath();
      atomicWriteSoul(soulPath, DEFAULT_SOUL_MD);
      return { success: true, raw: DEFAULT_SOUL_MD };
    } catch (error) {
      console.error('[Soul] reset-soul error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('export-soul', async (_event, payload) => {
    try {
      const soulPath = getSoulPath();
      const rawToExport = typeof payload?.raw === 'string' && isValidSoulContent(payload.raw)
        ? stripControlChars(payload.raw)
        : (fs.existsSync(soulPath) ? fs.readFileSync(soulPath, 'utf8') : DEFAULT_SOUL_MD);

      const result = await dialog.showSaveDialog({
        title: 'Export Cortexa Soul',
        defaultPath: path.join(app.getPath('documents'), 'SOUL.md'),
        filters: [{ name: 'Markdown Files', extensions: ['md'] }],
      });

      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true };
      }

      fs.writeFileSync(result.filePath, rawToExport, 'utf8');
      return { success: true, filePath: result.filePath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('import-soul', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Import Cortexa Soul',
        properties: ['openFile'],
        filters: [{ name: 'Markdown Files', extensions: ['md'] }],
      });

      if (result.canceled || !result.filePaths?.length) {
        return { success: false, canceled: true };
      }

      const chosenPath = result.filePaths[0];
      const raw = stripControlChars(fs.readFileSync(chosenPath, 'utf8'));
      const byteLength = Buffer.byteLength(raw, 'utf8');
      if (byteLength > MAX_SOUL_BYTES) {
        return { success: false, error: 'Imported file exceeds the 8 KB limit.' };
      }
      if (!isValidSoulContent(raw)) {
        return { success: false, error: 'Imported file is not a valid SOUL.md document.' };
      }

      const soulPath = getSoulPath();
      atomicWriteSoul(soulPath, raw);
      return { success: true, raw, filePath: chosenPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerSoulHandlers, DEFAULT_SOUL_MD, MAX_SOUL_BYTES };
