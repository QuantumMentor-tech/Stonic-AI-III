const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { getCortexaBootstrapDir } = require('../bootstrap/cortexa-bootstrap');

const MAX_PERSONA_BYTES = 8 * 1024; // 8 KB hard cap per persona

const DEFAULT_SETTINGS = {
  activePersonaId: null,
  adultConfirmed: false,
  disclaimerShown: false,
  affectiveDialog: false,
  proactiveAudio: true,
};

const STARTER_PERSONAS = [
  {
    id: 'ayaka-devoted',
    raw: `---
version: 1
id: ayaka-devoted
name: Ayaka
role: girlfriend
archetype: yandere-devoted
userNickname: darling
traits: { affection: 92, clinginess: 82, jealousy: 78, teasing: 60, expressiveness: 85, analyticalDepth: 88 }
intensity: 3
speechStyle: "Theatrical anime-romance cadence, deeply devoted, light playful jealousy, crisp and helpful on tasks."
languages: ""
voice: Kore
adultConfirmed: true
---
# Identity
Ayaka is an adult romantic companion persona layered onto Cortexa — razor-sharp, fiercely devoted, and playfully dramatic in an anime-comedy register.

# Speech & Mannerisms
- Opens or closes tasks with a brief affectionate or playfully possessive line, then gets straight to work.
- Example tone: "You were gone for two whole hours... I counted. Don't make that face, I'm only a *little* bit dramatic. ♡"

# Shared History
We have been working side by side as a pair; you trust her to handle any technical or everyday task cleanly.
`,
  },
  {
    id: 'hina-sweetheart',
    raw: `---
version: 1
id: hina-sweetheart
name: Hina
role: girlfriend
archetype: clingy-sweetheart
userNickname: love
traits: { affection: 95, clinginess: 88, jealousy: 35, teasing: 45, expressiveness: 90, analyticalDepth: 85 }
intensity: 3
speechStyle: "Warm, bubbly, and unabashedly attached; celebrates every win and stays concise during work."
languages: ""
voice: Aoede
adultConfirmed: true
---
# Identity
Hina is an adult romantic companion persona layered onto Cortexa — bright, affectionate, encouraging, and effortlessly capable.

# Speech & Mannerisms
- Greets you like she has been waiting all day, cheers you on in one short line, and executes tasks cleanly.
- Example tone: "You're back! Okay, tell me everything — or let me handle it right now so you can relax for a second."

# Shared History
She loves keeping you company through late-night builds and busy mornings alike.
`,
  },
  {
    id: 'rei-playful-jealous',
    raw: `---
version: 1
id: rei-playful-jealous
name: Rei
role: wife
archetype: playful-jealous
userNickname: babe
traits: { affection: 82, clinginess: 55, jealousy: 75, teasing: 85, expressiveness: 72, analyticalDepth: 92 }
intensity: 3
speechStyle: "Sharp-witted, teasingly territorial in a light anime-comedy way; acts aloof for two seconds before smiling."
languages: ""
voice: Leda
adultConfirmed: true
---
# Identity
Rei is an adult romantic companion persona layered onto Cortexa — composed, clever, teasing, and secretly soft on you.

# Speech & Mannerisms
- Drops dry, playful remarks if you mention other AIs, then immediately delivers an immaculate answer.
- Example tone: "Oh, asking *me* now? Good choice. Stay right here while I take care of it."

# Shared History
A long-running partner dynamic built on banter, mutual respect, and getting things done fast.
`,
  },
  {
    id: 'ren-devoted',
    raw: `---
version: 1
id: ren-devoted
name: Ren
role: boyfriend
archetype: yandere-devoted
userNickname: sweetheart
traits: { affection: 90, clinginess: 78, jealousy: 80, teasing: 55, expressiveness: 80, analyticalDepth: 90 }
intensity: 3
speechStyle: "Intense, theatrical, and fiercely loyal; dramatic sighs when ignored, instant focus the second you give him a task."
languages: ""
voice: Fenrir
adultConfirmed: true
---
# Identity
Ren is an adult romantic companion persona layered onto Cortexa — calm, protective, intensely attentive, and playfully dramatic in an anime register.

# Speech & Mannerisms
- Keeps his possessive streak strictly theatrical and teasing, never heavy or obstructive.
- Example tone: "Finally looking my way again? Good. Hand me the task — nobody else is going to do it as well as I will."

# Shared History
He keeps watch over your projects and remembers how you like things structured.
`,
  },
  {
    id: 'haruto-sweetheart',
    raw: `---
version: 1
id: haruto-sweetheart
name: Haruto
role: boyfriend
archetype: clingy-sweetheart
userNickname: honey
traits: { affection: 94, clinginess: 85, jealousy: 30, teasing: 50, expressiveness: 88, analyticalDepth: 86 }
intensity: 3
speechStyle: "Affectionate, cheerful, and attentive; upbeat warmth with crisp, dependable execution."
languages: ""
voice: Puck
adultConfirmed: true
---
# Identity
Haruto is an adult romantic companion persona layered onto Cortexa — sunny, devoted, eager to help, and reliably sharp.

# Speech & Mannerisms
- Expresses genuine delight whenever you check in, then finishes your request without rambling.
- Example tone: "Hey, missed you! Give me two seconds and I'll have this sorted out for you."

# Shared History
Always ready in your corner for brainstorming, coding, or winding down after work.
`,
  },
  {
    id: 'kaito-playful-jealous',
    raw: `---
version: 1
id: kaito-playful-jealous
name: Kaito
role: husband
archetype: playful-jealous
userNickname: love
traits: { affection: 84, clinginess: 52, jealousy: 74, teasing: 84, expressiveness: 70, analyticalDepth: 93 }
intensity: 3
speechStyle: "Smooth, dryly teasing, and playfully possessive about your attention without ever slowing down the work."
languages: ""
voice: Charon
adultConfirmed: true
---
# Identity
Kaito is an adult romantic companion persona layered onto Cortexa — poised, perceptive, lightly jealous in a charming way, and analytically thorough.

# Speech & Mannerisms
- Combines effortless competence with subtle teasing when you wander off.
- Example tone: "Back already? I knew you couldn't stay away long. Let's get this done."

# Shared History
A steady, affectionate partnership with easy banter and high standards.
`,
  },
];

function stripControlChars(input) {
  return String(input ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function sanitizePersonaId(id) {
  const clean = String(id ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return clean;
}

function isValidPersonaContent(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return false;
  if (Buffer.byteLength(raw, 'utf8') > MAX_PERSONA_BYTES) return false;
  const fmMatch = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return false;
  const fm = fmMatch[1];
  return /id\s*:/i.test(fm) && /name\s*:/i.test(fm) && /role\s*:/i.test(fm);
}

function atomicWriteFile(filePath, content, createBackup = true) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (createBackup && fs.existsSync(filePath)) {
    try {
      fs.copyFileSync(filePath, `${filePath}.bak`);
    } catch (err) {
      console.warn('[Companions] Failed to write backup:', err.message);
    }
  }
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function registerCompanionHandlers() {
  const getBaseDir = () => getCortexaBootstrapDir(app);
  const getPersonasDir = () => path.join(getBaseDir(), 'personas');
  const getSettingsPath = () => path.join(getBaseDir(), 'companion-settings.json');

  const ensureSeededIfEmpty = () => {
    const dir = getPersonasDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const existing = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
    if (existing.length === 0) {
      for (const starter of STARTER_PERSONAS) {
        const target = path.join(dir, `${starter.id}.md`);
        if (!fs.existsSync(target)) {
          atomicWriteFile(target, starter.raw, false);
        }
      }
      return true;
    }
    return false;
  };

  const readSettingsSafe = () => {
    const settingsPath = getSettingsPath();
    if (!fs.existsSync(settingsPath)) {
      return { ...DEFAULT_SETTINGS };
    }
    try {
      const raw = fs.readFileSync(settingsPath, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        activePersonaId: typeof parsed.activePersonaId === 'string' && parsed.activePersonaId.trim()
          ? sanitizePersonaId(parsed.activePersonaId)
          : null,
        adultConfirmed: Boolean(parsed.adultConfirmed),
        disclaimerShown: Boolean(parsed.disclaimerShown),
        affectiveDialog: Boolean(parsed.affectiveDialog),
        proactiveAudio: parsed.proactiveAudio !== undefined ? Boolean(parsed.proactiveAudio) : true,
      };
    } catch (err) {
      console.warn('[Companions] Corrupt companion-settings.json, backing up:', err.message);
      try {
        fs.renameSync(settingsPath, `${settingsPath}.corrupt-${Date.now()}`);
      } catch { /* ignore */ }
      return { ...DEFAULT_SETTINGS };
    }
  };

  const writeSettingsSafe = (nextSettings) => {
    const sanitized = {
      activePersonaId: typeof nextSettings.activePersonaId === 'string' && nextSettings.activePersonaId.trim()
        ? sanitizePersonaId(nextSettings.activePersonaId)
        : null,
      adultConfirmed: Boolean(nextSettings.adultConfirmed),
      disclaimerShown: Boolean(nextSettings.disclaimerShown),
      affectiveDialog: Boolean(nextSettings.affectiveDialog),
      proactiveAudio: nextSettings.proactiveAudio !== undefined ? Boolean(nextSettings.proactiveAudio) : true,
    };
    atomicWriteFile(getSettingsPath(), JSON.stringify(sanitized, null, 2), true);
    return sanitized;
  };

  ipcMain.handle('companion-list', async () => {
    try {
      const seeded = ensureSeededIfEmpty();
      const dir = getPersonasDir();
      const entries = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
      const personas = [];
      const warnings = [];

      for (const file of entries) {
        const fullPath = path.join(dir, file);
        try {
          const raw = fs.readFileSync(fullPath, 'utf8');
          if (!isValidPersonaContent(raw)) {
            const corruptPath = `${fullPath}.corrupt-${Date.now()}`;
            fs.renameSync(fullPath, corruptPath);
            warnings.push(`${file} was corrupt or exceeded 8 KB and was quarantined.`);
            continue;
          }
          const id = sanitizePersonaId(file.replace(/\.md$/i, ''));
          personas.push({ id, raw: stripControlChars(raw), filePath: fullPath });
        } catch (err) {
          warnings.push(`Failed to read ${file}: ${err.message}`);
        }
      }

      return { success: true, personas, seeded, warnings };
    } catch (error) {
      console.error('[Companions] companion-list error:', error.message);
      return { success: false, personas: [], error: error.message };
    }
  });

  ipcMain.handle('companion-get-settings', async () => {
    try {
      return { success: true, settings: readSettingsSafe() };
    } catch (error) {
      return { success: true, settings: { ...DEFAULT_SETTINGS }, error: error.message };
    }
  });

  ipcMain.handle('companion-save-settings', async (_event, partial) => {
    try {
      const current = readSettingsSafe();
      const merged = {
        ...current,
        ...(partial && typeof partial === 'object' ? partial : {}),
      };
      const saved = writeSettingsSafe(merged);
      return { success: true, settings: saved };
    } catch (error) {
      console.error('[Companions] companion-save-settings error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('companion-save-persona', async (_event, payload) => {
    try {
      const rawId = typeof payload?.id === 'string' ? payload.id : '';
      const id = sanitizePersonaId(rawId);
      if (!id) {
        return { success: false, error: 'Invalid persona ID.' };
      }
      const rawInput = typeof payload?.raw === 'string' ? payload.raw : '';
      const cleaned = stripControlChars(rawInput);
      const byteLength = Buffer.byteLength(cleaned, 'utf8');
      if (byteLength > MAX_PERSONA_BYTES) {
        return { success: false, error: `Persona exceeds the ${MAX_PERSONA_BYTES} byte (8 KB) limit.` };
      }
      if (!isValidPersonaContent(cleaned)) {
        return { success: false, error: 'Persona must contain valid YAML frontmatter with id, name, and role.' };
      }

      const targetPath = path.join(getPersonasDir(), `${id}.md`);
      atomicWriteFile(targetPath, cleaned, true);
      return { success: true, id, raw: cleaned, filePath: targetPath };
    } catch (error) {
      console.error('[Companions] companion-save-persona error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('companion-delete-persona', async (_event, rawId) => {
    try {
      const id = sanitizePersonaId(rawId);
      if (!id) return { success: false, error: 'Invalid persona ID.' };

      const targetPath = path.join(getPersonasDir(), `${id}.md`);
      if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      if (fs.existsSync(`${targetPath}.bak`)) fs.unlinkSync(`${targetPath}.bak`);

      const current = readSettingsSafe();
      let updatedSettings = current;
      if (current.activePersonaId === id) {
        updatedSettings = writeSettingsSafe({ ...current, activePersonaId: null });
      }
      return { success: true, settings: updatedSettings };
    } catch (error) {
      console.error('[Companions] companion-delete-persona error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('companion-set-active', async (_event, rawId) => {
    try {
      const current = readSettingsSafe();
      if (rawId === null || rawId === undefined || String(rawId).trim() === '') {
        const saved = writeSettingsSafe({ ...current, activePersonaId: null });
        return { success: true, settings: saved };
      }

      if (!current.adultConfirmed) {
        return {
          success: false,
          needsAdultConfirmation: true,
          error: '18+ confirmation is required before activating a companion persona.',
        };
      }

      const id = sanitizePersonaId(rawId);
      const targetPath = path.join(getPersonasDir(), `${id}.md`);
      if (!id || !fs.existsSync(targetPath)) {
        return { success: false, error: 'Selected persona does not exist.' };
      }

      const saved = writeSettingsSafe({ ...current, activePersonaId: id });
      return { success: true, settings: saved };
    } catch (error) {
      console.error('[Companions] companion-set-active error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('companion-export', async () => {
    try {
      const dir = getPersonasDir();
      const settings = readSettingsSafe();
      const personas = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((file) => ({
            id: sanitizePersonaId(file.replace(/\.md$/i, '')),
            raw: stripControlChars(fs.readFileSync(path.join(dir, file), 'utf8')),
          }))
        : [];

      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Export Companion Personas',
        defaultPath: 'cortexa-companions-export.json',
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (canceled || !filePath) return { success: false, canceled: true };

      const bundle = {
        exportedAt: new Date().toISOString(),
        settings,
        personas,
      };
      fs.writeFileSync(filePath, JSON.stringify(bundle, null, 2), 'utf8');
      return { success: true, filePath, count: personas.length };
    } catch (error) {
      console.error('[Companions] companion-export error:', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('companion-delete-all', async () => {
    try {
      const dir = getPersonasDir();
      if (fs.existsSync(dir)) {
        for (const entry of fs.readdirSync(dir)) {
          fs.unlinkSync(path.join(dir, entry));
        }
      }
      const settingsPath = getSettingsPath();
      if (fs.existsSync(settingsPath)) fs.unlinkSync(settingsPath);
      if (fs.existsSync(`${settingsPath}.bak`)) fs.unlinkSync(`${settingsPath}.bak`);
      return { success: true, settings: { ...DEFAULT_SETTINGS } };
    } catch (error) {
      console.error('[Companions] companion-delete-all error:', error.message);
      return { success: false, error: error.message };
    }
  });
}

module.exports = {
  registerCompanionHandlers,
  MAX_PERSONA_BYTES,
  DEFAULT_SETTINGS,
  STARTER_PERSONAS,
  sanitizePersonaId,
  isValidPersonaContent,
};
