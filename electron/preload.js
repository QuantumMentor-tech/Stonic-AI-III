const { contextBridge, ipcRenderer, webFrame } = require('electron');

const SOUL_CHANNELS = new Set([
    'read-soul',
    'write-soul',
    'reset-soul',
    'export-soul',
    'import-soul',
]);

const COMPANION_CHANNELS = new Set([
    'companion-list',
    'companion-get-settings',
    'companion-save-settings',
    'companion-save-persona',
    'companion-delete-persona',
    'companion-set-active',
    'companion-export',
    'companion-delete-all',
]);

contextBridge.exposeInMainWorld('electronAPI', {
    // ... existing apis ...
    onUpdateLog: (callback) => ipcRenderer.on('update-log', (_event, value) => callback(value)),
    // ... existing apis ...
    setZoomFactor: (factor) => webFrame.setZoomFactor(factor),
    getZoomFactor: () => webFrame.getZoomFactor(),
    invoke: (channel, ...args) => {
        if (typeof channel !== 'string' || !channel.trim()) {
            return Promise.reject(new Error('Invalid IPC channel'));
        }
        if (channel.endsWith('-soul') && !SOUL_CHANNELS.has(channel)) {
            return Promise.reject(new Error(`Unauthorized Soul IPC channel: ${channel}`));
        }
        if (channel.startsWith('companion-') && !COMPANION_CHANNELS.has(channel)) {
            return Promise.reject(new Error(`Unauthorized Companion IPC channel: ${channel}`));
        }
        return ipcRenderer.invoke(channel, ...args);
    },
    send: (channel, ...args) => ipcRenderer.send(channel, ...args),
    on: (channel, callback) => {
        const subscription = (_event, ...args) => callback(...args);
        ipcRenderer.on(channel, subscription);
        return () => ipcRenderer.removeListener(channel, subscription);
    }
});
