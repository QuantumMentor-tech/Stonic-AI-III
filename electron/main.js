const { app, BrowserWindow, ipcMain, powerSaveBlocker, nativeImage, desktopCapturer } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');
const { dialog, shell } = require('electron');
const mime = require('mime-types');
const si = require('systeminformation');
const screenshot = require('screenshot-desktop');
const axios = require('axios');
const { clipboard, Notification } = require('electron');
const http = require('http');
const WebSocket = require('ws');
require('dotenv').config();
const bootstrapHelpers = require('./main/bootstrap/cortexa-bootstrap');
const { migrateLegacyData } = require('./main/bootstrap/migrate-legacy-data');
const { registerDomainHandlers } = require('./main/ipc');

// Ensure consistent userData path (AppData/Roaming/Cortexa) and Windows AppUserModelId
app.setName('Cortexa');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.stonic.dsktp');
}
// Run legacy data migration BEFORE Chromium initializes userData (Cache, Local Storage, SingleInstanceLock)
migrateLegacyData(app);

let wakeWordProcess = null;

// Production Server for YouTube embeds (file:// origin is blocked by YouTube)
let productionServer = null;
let productionPort = 45678;

// Document Parsers
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

let currentVertexToken = null;


ipcMain.handle('open-external-link', async (event, url) => {
  return shell.openExternal(url);
});

// NEURAL BROWSER GLOBAL HANDLERS
app.on('open-cortexa-neural-browser', (url) => {
  console.log('[Main] Received open-cortexa-neural-browser event:', url);
  createBrowserWindow(url);
});

app.on('sync-cortexa-neural-browser', (url) => {
  BrowserWindow.getAllWindows().forEach(win => {
    if (win.webContents.getURL().includes('mode=browser')) {
      win.webContents.send('neural-browser-sync', url);
    }
  });
});

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
let mainWindow;
let videoWindows = new Set();


// Initialize Google GenAI SDK
const { GoogleGenAI } = require('@google/genai');

let powerSaveId = null;
// Splash screen removed in favor of React-based loading screen



const ensureCortexaDirectories = () => bootstrapHelpers.ensureCortexaDirectories(app);
const getCortexaBootstrapDir = () => bootstrapHelpers.getCortexaBootstrapDir(app);
const getCortexaMemoryDir = () => bootstrapHelpers.getCortexaMemoryDir(app);

function createWindow() {
  // Ensure directories exist before UI loads
  ensureCortexaDirectories();

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    transparent: false, backgroundColor: '#000000', alwaysOnTop: false, frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#07090c',
      symbolColor: '#ffffff',
      height: 44
    },
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      webSecurity: false, // CRITICAL: Allow YouTube iframe to load in production
      allowRunningInsecureContent: true, // Allow external media content
    },
    autoHideMenuBar: true,
    icon: nativeImage.createFromPath(
      process.env.NODE_ENV === 'development'
        ? path.join(__dirname, '../public/logo.png')
        : path.join(process.resourcesPath, 'public/logo.png')
    )
  });

  mainWindow.once('ready-to-show', () => {
    console.log('[Main] ready-to-show fired, showing mainWindow');
    mainWindow.maximize();
    mainWindow.show();
    mainWindow.focus();
  });

  // Fallback: ensure window becomes visible even if ready-to-show is delayed
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      console.log('[Main] Fallback show triggered');
      mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
    }
  }, 3000);

  mainWindow.webContents.on('did-start-loading', () => {
    console.log('[Main] did-start-loading');
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[Main] did-finish-load:', mainWindow.webContents.getURL());
    if (!mainWindow.isVisible()) {
      mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Main] Window failed to load (${errorCode}): ${errorDescription} -> ${validatedURL}`);
    if (process.env.NODE_ENV === 'development' && validatedURL.includes('localhost:5173')) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL('http://127.0.0.1:5173');
        }
      }, 1000);
    }
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    // PRODUCTION: Serve via local HTTP server (YouTube blocks file:// embeds)
    startProductionServer().then(port => {
      mainWindow.loadURL(`http://localhost:${port}/index.html`);
    }).catch(err => {
      console.error('Failed to start production server:', err);
      // Fallback to file loading if server fails
      mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  }

  return mainWindow;
}

function createVideoWindow(videoId) {
  let videoWin = new BrowserWindow({
    width: 800,
    height: 500,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
    },
    icon: nativeImage.createFromPath(
      process.env.NODE_ENV === 'development'
        ? path.join(__dirname, '../public/logo.png')
        : path.join(process.resourcesPath, 'public/logo.png')
    )
  });

  videoWindows.add(videoWin);

  const urlParam = `?videoId=${videoId}&mode=player`;
  
  if (process.env.NODE_ENV === 'development') {
    videoWin.loadURL(`http://localhost:5173${urlParam}`);
  } else {
    startProductionServer().then(port => {
      videoWin.loadURL(`http://localhost:${port}/index.html${urlParam}`);
    });
  }

  videoWin.on('closed', () => {
    videoWindows.delete(videoWin);
  });

  return videoWin;
}

function createBrowserWindow(url = '') {
  let browserWin = new BrowserWindow({
    width: 900,
    height: 600,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      webSecurity: false,
    },
    show: false,
    icon: nativeImage.createFromPath(
      process.env.NODE_ENV === 'development'
        ? path.join(__dirname, '../public/logo.png')
        : path.join(process.resourcesPath, 'public/logo.png')
    )
  });

  browserWin.center();

  browserWin.once('ready-to-show', () => {
    console.log('[Main] Neural Browser Window Ready-to-show');
    browserWin.show();
    browserWin.focus();
  });

  // Fallback show if ready-to-show is too slow
  setTimeout(() => {
    if (browserWin && !browserWin.isVisible()) {
        console.log('[Main] Neural Browser Fallback Show');
        browserWin.show();
    }
  }, 3000);

  const urlParam = `#mode=browser${url ? `&url=${encodeURIComponent(url)}` : ''}`;
  
  if (process.env.NODE_ENV === 'development') {
    browserWin.loadURL(`http://localhost:5173/${urlParam}`);
  } else {
    startProductionServer().then(port => {
      browserWin.loadURL(`http://localhost:${port}/index.html${urlParam}`);
    });
  }

  return browserWin;
}

// Production HTTP Server - serves dist folder on localhost
function startProductionServer() {
  return new Promise((resolve, reject) => {
    const distPath = path.join(__dirname, '../dist');

    productionServer = http.createServer((req, res) => {
      let filePath = path.join(distPath, req.url === '/' ? 'index.html' : req.url);

      // Security: prevent directory traversal
      if (!filePath.startsWith(distPath)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const extname = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.wav': 'audio/wav',
        '.mp3': 'audio/mpeg',
        '.mp4': 'video/mp4',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.ttf': 'font/ttf',
        '.ico': 'image/x-icon'
      };

      const contentType = mimeTypes[extname] || 'application/octet-stream';

      fs.readFile(filePath, (error, content) => {
        if (error) {
          if (error.code === 'ENOENT') {
            // SPA fallback - serve index.html for any unknown route
            fs.readFile(path.join(distPath, 'index.html'), (err, indexContent) => {
              if (err) {
                res.writeHead(500);
                res.end('Server Error');
              } else {
                res.writeHead(200, { 'Content-Type': 'text/html' });
                res.end(indexContent, 'utf-8');
              }
            });
          } else {
            res.writeHead(500);
            res.end(`Server Error: ${error.code}`);
          }
        } else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content, 'utf-8');
        }
      });
    });

    productionServer.listen(productionPort, '127.0.0.1', () => {
      console.log(`Production server running at http://localhost:${productionPort}`);
      resolve(productionPort);
    });

    productionServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        productionPort++;
        productionServer.listen(productionPort, '127.0.0.1');
      } else {
        reject(err);
      }
    });
  });
}


function setupPermissions(session) {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowedPermissions = ['media', 'camera', 'microphone'];
    if (allowedPermissions.includes(permission)) {
      callback(true);
    } else {
      callback(false);
    }
  });
}

// Utility Paths
const getMemoryPath = () => path.join(app.getPath('userData'), 'memories.json');
const getUserProfilePath = () => path.join(app.getPath('userData'), 'user_profile.json');
const getDashboardSettingsPath = () => path.join(app.getPath('userData'), 'dashboard_settings.json');
const getFolderConfigPath = () => path.join(app.getPath('userData'), 'imported_folders.json');
const getVaultPath = () => path.join(app.getPath('documents'), 'Cortexa_Vault');
const getHistoryPath = () => path.join(app.getPath('userData'), 'history.json');
const getHistorySettingsPath = () => path.join(app.getPath('userData'), 'history_settings.json');
const getContactsPath = () => path.join(app.getPath('userData'), 'contacts.json');
const getNotesPath = () => path.join(app.getPath('userData'), 'notes.json');
const getTasksPath = () => path.join(app.getPath('userData'), 'tasks.json');
const getSecretKeyPath = () => path.join(app.getPath('userData'), 'secret_key.json');
const getGroqKeyPath = () => path.join(app.getPath('userData'), 'groq_key.json');
const getOpenAIKeyPath = () => path.join(app.getPath('userData'), 'openai_key.json');
const getOpenRouterKeyPath = () => path.join(app.getPath('userData'), 'openrouter_key.json');
const getKimiKeyPath = () => path.join(app.getPath('userData'), 'kimi_key.json');
const getThinkingSettingsPath = () => path.join(app.getPath('userData'), 'thinking_settings.json');
const getGeminiPreferencePath = () => path.join(app.getPath('userData'), 'gemini_preference.json');
const getVoiceAssistantModePath = () => path.join(app.getPath('userData'), 'voice_assistant_mode.json');
const getVoiceProviderPath = () => path.join(app.getPath('userData'), 'voice_provider_preference.json');
const getChatsPath = () => path.join(app.getPath('userData'), 'chats.json');
const getCustomModelsPath = () => path.join(app.getPath('userData'), 'custom_models.json');




// --- IPC Handlers Registration ---
function registerHandlers() {
  ipcMain.handle('get-stored-user', async () => {
    return null;
  });

  ipcMain.handle('play-youtube-video', async (event, videoId) => {
    createVideoWindow(videoId);
    return true;
  });

  ipcMain.handle('close-window', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.close();
    return true;
  });

  ipcMain.handle('minimize-window', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.minimize();
    return true;
  });

  ipcMain.handle('open-neural-browser', async (event, url) => {
    createBrowserWindow(url);
    return true;
  });
  // Listener removed from here to global scope

  // Custom Models Persistence
  ipcMain.handle('get-custom-models', async () => {
    try {
      const p = getCustomModelsPath();
      if (fs.existsSync(p)) {
        const saved = JSON.parse(fs.readFileSync(p, 'utf8'));
        return {
          openRouter: Array.isArray(saved?.openRouter) ? saved.openRouter : [],
          gemini: Array.isArray(saved?.gemini) ? saved.gemini : [],
          openai: Array.isArray(saved?.openai) ? saved.openai : []
        };
      }
      return { openRouter: [], gemini: [], openai: [] };
    } catch (e) { return { openRouter: [], gemini: [], openai: [] }; }
  });

  ipcMain.handle('save-custom-models', async (event, models) => {
    try {
      const normalizedModels = {
        openRouter: Array.isArray(models?.openRouter) ? models.openRouter : [],
        gemini: Array.isArray(models?.gemini) ? models.gemini : [],
        openai: Array.isArray(models?.openai) ? models.openai : []
      };
      fs.writeFileSync(getCustomModelsPath(), JSON.stringify(normalizedModels, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Memory Management
  ipcMain.handle('load-memories', async () => {
    try {
      const p = getMemoryPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-memories', async (event, memories) => {
    try {
      fs.writeFileSync(getMemoryPath(), JSON.stringify(memories, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // ---------------------------------------
  //  BOOTSTRAP FILE SYSTEM (.cortexa/)
  // ---------------------------------------

  // Read all bootstrap files for system prompt injection
  ipcMain.handle('read-bootstrap-files', async () => {
    try {
      const dir = getCortexaBootstrapDir();

      const readSafely = (filePath) => {
        try {
          if (fs.existsSync(filePath)) return fs.readFileSync(filePath, 'utf8');
          return '';
        } catch { return ''; }
      };

      // Read USER.md and MEMORY.md
      const user = readSafely(path.join(dir, 'USER.md'));
      const memory = readSafely(path.join(dir, 'MEMORY.md'));

      return {
        user,
        memory
      };
    } catch (e) {
      console.error('[Bootstrap] Failed to read bootstrap files:', e);
      return { user: '', memory: '' };
    }
  });

  // Write/update a bootstrap file (USER.md or MEMORY.md)
  ipcMain.handle('write-bootstrap-file', async (event, { filename, content }) => {
    try {
      // Security: only allow specific files
      const allowedFiles = ['USER.md', 'MEMORY.md'];
      if (!allowedFiles.includes(filename)) {
        console.warn(`[Bootstrap] Blocked write to unauthorized file: ${filename}`);
        return false;
      }

      const dir = getCortexaBootstrapDir();
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      fs.writeFileSync(path.join(dir, filename), content, 'utf8');
      console.log(`[Bootstrap] Updated ${filename}`);
      return true;
    } catch (e) {
      console.error(`[Bootstrap] Failed to write ${filename}:`, e);
      return false;
    }
  });



  // User Profile
  ipcMain.handle('load-user-profile', async () => {
    try {
      const p = getUserProfilePath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return {};
    } catch (e) { return {}; }
  });

  ipcMain.handle('save-user-profile', async (event, profile) => {
    try {
      fs.writeFileSync(getUserProfilePath(), JSON.stringify(profile, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Dashboard Settings & Fetching
  ipcMain.handle('load-dashboard-settings', async () => {
    try {
      const p = getDashboardSettingsPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return { interests: ['Tech', 'Pakistan', 'Global Economy'], refreshInterval: 3600 };
    } catch (e) { return { interests: [], refreshInterval: 3600 }; }
  });

  ipcMain.handle('save-dashboard-settings', async (event, settings) => {
    try {
      fs.writeFileSync(getDashboardSettingsPath(), JSON.stringify(settings, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('fetch-dashboard-data', async (event, { location, interests }) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error('API Key missing');
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Search for top 5 news headlines for: ${interests.join(', ')} in ${location || 'Pakistan'}. Also get weather. Respond in ROMAN URDU and return JSON: {"headlines": [...], "weather": {"today": "...", "tomorrow": "...", "dayAfter": "..."}}`;
      const result = await ai.models.generateContent({
        model: "gemini-1.5-flash",
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ googleSearch: {} }]
      });
      const text = result.response.text();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      return jsonMatch ? JSON.parse(jsonMatch[0]) : { headlines: ['Error parsing data'], weather: { today: 'N/A' } };
    } catch (error) {
      return { headlines: [`Error: ${error.message}`], weather: { today: "Error ??" } };
    }
  });

  // History
  ipcMain.handle('load-history', async () => {
    try {
      const p = getHistoryPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-history', async (event, history) => {
    try {
      fs.writeFileSync(getHistoryPath(), JSON.stringify(history, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('clear-history', async () => {
    try {
      const p = getHistoryPath();
      if (fs.existsSync(p)) fs.unlinkSync(p);
      return true;
    } catch (e) { return false; }
  });

  // Multi-Chat Management
  ipcMain.handle('load-chats', async () => {
    try {
      const p = getChatsPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));

      // Fallback to legacy history if exists
      const h = getHistoryPath();
      if (fs.existsSync(h)) {
        const legacyMessages = JSON.parse(fs.readFileSync(h, 'utf8'));
        if (legacyMessages && legacyMessages.length > 0) {
          const firstChat = {
            id: 'legacy-history',
            title: 'Legacy Chat',
            messages: legacyMessages,
            timestamp: Date.now(),
            model: 'Claude 4.5 Sonnet'
          };
          return [firstChat];
        }
      }
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-chats', async (event, chats) => {
    try {
      fs.writeFileSync(getChatsPath(), JSON.stringify(chats, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('load-history-settings', async () => {
    try {
      const p = getHistorySettingsPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return { maxContextMessages: 20, storeHistory: true };
    } catch (e) { return { maxContextMessages: 20, storeHistory: true }; }
  });

  ipcMain.handle('save-history-settings', async (event, settings) => {
    try {
      fs.writeFileSync(getHistorySettingsPath(), JSON.stringify(settings, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Contacts
  ipcMain.handle('load-contacts', async () => {
    try {
      const p = getContactsPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-contacts', async (event, contacts) => {
    try {
      fs.writeFileSync(getContactsPath(), JSON.stringify(contacts, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Notes
  ipcMain.handle('load-notes', async () => {
    try {
      const p = getNotesPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-notes', async (event, notes) => {
    try {
      fs.writeFileSync(getNotesPath(), JSON.stringify(notes, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Tasks
  ipcMain.handle('load-tasks', async () => {
    try {
      const p = getTasksPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-tasks', async (event, tasks) => {
    try {
      fs.writeFileSync(getTasksPath(), JSON.stringify(tasks, null, 2));
      return true;
    } catch (e) { return false; }
  });

  const getMarkdownNotesPath = () => path.join(app.getPath('documents'), 'Cortexa Data');

  ipcMain.handle('get-documents-path', async () => {
    return app.getPath('documents');
  });

  ipcMain.handle('get-notes-path', async () => {
    const notesPath = path.join(app.getPath('documents'), 'Cortexa Data');
    if (!fs.existsSync(notesPath)) {
      fs.mkdirSync(notesPath, { recursive: true });
    }
    return notesPath;
  });

  // Alias for AI/Frontend clarity - Returns Cortexa Data folder path
  ipcMain.handle('get-cortexa-data-path', async () => {
    const cortexaDataPath = path.join(app.getPath('documents'), 'Cortexa Data');
    if (!fs.existsSync(cortexaDataPath)) {
      fs.mkdirSync(cortexaDataPath, { recursive: true });
    }
    return cortexaDataPath;
  });


  // Vault & Folders
  ipcMain.handle('initialize-vault', async () => {
    console.log('IPC: Initializing Vault...');
    try {
      // 1. Initialize Markdown Notes Folder (ONLY)
      const notesDir = getMarkdownNotesPath();
      if (!fs.existsSync(notesDir)) {
        fs.mkdirSync(notesDir, { recursive: true });
        console.log('IPC: Re-created Cortexa Data:', notesDir);
      }

      return { notesDir };
    } catch (e) {
      console.error('IPC: Vault Initialization Failed:', e);
      // Fallback: Return at least the notes path
      try { return { notesDir: getMarkdownNotesPath() }; } catch (err) { return null; }
    }
  });

  ipcMain.handle('open-vault-folder', async (event, folderName) => {
    try {
      const folderPath = path.join(getVaultPath(), folderName);
      const open = (await import('open')).default;
      await open(folderPath);
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('load-imported-folders', async () => {
    try {
      const p = getFolderConfigPath();
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
      return [];
    } catch (e) { return []; }
  });

  ipcMain.handle('save-imported-folders', async (event, folders) => {
    try {
      fs.writeFileSync(getFolderConfigPath(), JSON.stringify(folders, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('pick-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Folder to Import'
    });
    if (canceled || filePaths.length === 0) return null;
    return {
      name: path.basename(filePaths[0]),
      path: filePaths[0]
    };
  });

  // System Tools
  ipcMain.handle('get-gemini-token', async () => {
    try {
      if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
      const p = getSecretKeyPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.apiKey || data.geminiKey || null;
      }
      return null;
    } catch (e) {
      return process.env.GEMINI_API_KEY || null;
    }
  });

  ipcMain.handle('register-vertex-token', async (event, token) => {
    currentVertexToken = token;
    return true;
  });

  ipcMain.handle('save-gemini-token', async (event, apiKey) => {
    try {
      const p = getSecretKeyPath();
      let data = {};
      if (fs.existsSync(p)) {
        try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { }
      }
      data.apiKey = apiKey; // Keep for backward compatibility
      data.geminiKey = apiKey;
      data.updatedAt = Date.now();
      fs.writeFileSync(p, JSON.stringify(data, null, 2));
      return true;
    } catch (e) {
      return false;
    }
  });

  ipcMain.handle('get-groq-token', async () => {
    try {
      if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY;
      const p = getGroqKeyPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.apiKey || null;
      }
      return null;
    } catch (e) { return process.env.GROQ_API_KEY || null; }
  });

  ipcMain.handle('save-groq-token', async (event, apiKey) => {
    try {
      fs.writeFileSync(getGroqKeyPath(), JSON.stringify({ apiKey, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('get-openai-token', async () => {
    try {
      if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
      const p = getOpenAIKeyPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.apiKey || null;
      }
      return null;
    } catch (e) { return process.env.OPENAI_API_KEY || null; }
  });

  ipcMain.handle('save-openai-token', async (event, apiKey) => {
    try {
      fs.writeFileSync(getOpenAIKeyPath(), JSON.stringify({ apiKey, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('get-openrouter-token', async () => {
    try {
      if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
      const p = getOpenRouterKeyPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.apiKey || null;
      }
      return null;
    } catch (e) { return process.env.OPENROUTER_API_KEY || null; }
  });

  ipcMain.handle('save-openrouter-token', async (event, apiKey) => {
    try {
      fs.writeFileSync(getOpenRouterKeyPath(), JSON.stringify({ apiKey, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('get-kimi-token', async () => {
    try {
      if (process.env.KIMI_API_KEY) return process.env.KIMI_API_KEY;
      const p = getKimiKeyPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.apiKey || null;
      }
      return null;
    } catch (e) { return process.env.KIMI_API_KEY || null; }
  });

  ipcMain.handle('save-kimi-token', async (event, apiKey) => {
    try {
      fs.writeFileSync(getKimiKeyPath(), JSON.stringify({ apiKey, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Thinking Mode Settings
  ipcMain.handle('get-thinking-enabled', async () => {
    try {
      const p = getThinkingSettingsPath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.enabled !== undefined ? data.enabled : true; // Default to true
      }
      return true; // Default to true if no settings file
    } catch (e) { return true; }
  });

  ipcMain.handle('save-thinking-enabled', async (event, enabled) => {
    try {
      fs.writeFileSync(getThinkingSettingsPath(), JSON.stringify({ enabled, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  // Gemini API Preference (Direct vs OpenRouter)
  ipcMain.handle('get-prefer-direct-gemini', async () => {
    try {
      const p = getGeminiPreferencePath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.preferDirect !== undefined ? data.preferDirect : false; // Default to OpenRouter
      }
      return false;
    } catch (e) { return false; }
  });

  ipcMain.handle('save-prefer-direct-gemini', async (event, preferDirect) => {
    try {
      fs.writeFileSync(getGeminiPreferencePath(), JSON.stringify({ preferDirect, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('get-voice-assistant-mode', async () => {
    try {
      const p = getVoiceAssistantModePath();
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return data.mode === 'direct' ? 'direct' : 'agentic';
      }
      return 'agentic';
    } catch (e) { return 'agentic'; }
  });

  ipcMain.handle('save-voice-assistant-mode', async (_event, mode) => {
    try {
      const normalizedMode = mode === 'direct' ? 'direct' : 'agentic';
      fs.writeFileSync(getVoiceAssistantModePath(), JSON.stringify({ mode: normalizedMode, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  ipcMain.handle('get-voice-provider', async () => {
    // Force OpenAI as the only provider temporarily per user request
    return 'openai';
  });

  ipcMain.handle('save-voice-provider', async (event, provider) => {
    try {
      const normalizedProvider = provider === 'openai' ? 'openai' : 'gemini';
      fs.writeFileSync(getVoiceProviderPath(), JSON.stringify({ provider: normalizedProvider, updatedAt: Date.now() }, null, 2));
      return true;
    } catch (e) { return false; }
  });

  registerDomainHandlers();

  ipcMain.handle('get-app-version', async () => {
    return app.getVersion();
  });

  // Register Browser Automation Handlers
  try {
    const { registerBrowserHandlers } = require('./services/browser-manager');
    registerBrowserHandlers();
  } catch (e) {
    console.error('Failed to register browser handlers:', e);
  }

  // Register Desktop Control Handlers (OS-level mouse, screenshot, windows)
  try {
    const { registerDesktopHandlers } = require('./services/desktop-manager');
    registerDesktopHandlers();
  } catch (e) {
    console.error('Failed to register desktop handlers:', e);
  }
}



function startWakeWordDetector(mainWindow) {
  if (wakeWordProcess) return;

  console.log('Starting Wake Word Detector (Python)...');
  wakeWordProcess = spawn('python', [path.join(__dirname, '../wake_word_bg.py')]);

  wakeWordProcess.stdout.on('data', (data) => {
    try {
      const output = data.toString().trim();
      const lines = output.split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;
        const result = JSON.parse(line);
        // Forward all events (WAKE_WORD, INFO, ERROR) to the UI
        mainWindow.webContents.send('wake-word-detected', result);
      }
    } catch (e) {
      console.error('Error parsing wake word output:', e);
    }
  });

  wakeWordProcess.stderr.on('data', (data) => {
    console.error(`Wake Word Error: ${data}`);
  });

  wakeWordProcess.on('close', (code) => {
    console.log(`Wake word process exited with code ${code}`);
    wakeWordProcess = null;
  });
}

app.on('window-all-closed', () => {
  // Cleanup production server
  if (productionServer) {
    productionServer.close();
    productionServer = null;
  }

  if (wakeWordProcess) {
    wakeWordProcess.kill();
    wakeWordProcess = null;
  }

  if (process.platform !== 'darwin') app.quit();
});

// SINGLE INSTANCE LOCK
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Someone tried to run a second instance, we should focus our window.
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  // Create myWindow, load the rest of the app, etc...
  app.whenReady().then(() => {
    const { session } = require('electron');
    setupPermissions(session);

    // ===== CRITICAL: Configure CSP to allow YouTube embeds in production =====
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; " +
            "connect-src * ws: wss: data: blob:; " +
            "media-src * data: blob:; " +
            "frame-src *; " +
            "img-src * data: blob:; " +
            "script-src * 'unsafe-inline' 'unsafe-eval'; " +
            "style-src * 'unsafe-inline'; " +
            "font-src * data:;"
          ]
        }
      });
    });

    // PRODUCTION: Remove CSP completely for local file protocol
    session.defaultSession.webRequest.onHeadersReceived({ urls: ['file://*'] }, (details, callback) => {
      const responseHeaders = { ...details.responseHeaders };
      delete responseHeaders['Content-Security-Policy'];
      delete responseHeaders['content-security-policy'];
      callback({ responseHeaders });
    });

    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['wss://*.aiplatform.googleapis.com/*', 'wss://generativelanguage.googleapis.com/*'] },
      (details, callback) => {
        if (currentVertexToken) {
          details.requestHeaders['Authorization'] = `Bearer ${currentVertexToken}`;
          console.log('[Vertex AI] Injected Authorization Bearer token into WebSocket request.');
        }
        callback({ requestHeaders: details.requestHeaders });
      }
    );

    registerHandlers();

    const createdWindow = createWindow();

    // Connect wake word detector to main window
    if (createdWindow) startWakeWordDetector(createdWindow);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        const win = createWindow();
        startWakeWordDetector(win);
      }
    });
  });
}




