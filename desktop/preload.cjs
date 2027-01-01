const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');

/* A File made by a script has no path, so only real drops from the system register anything. */
// A plain object with a "path" of its own must never count: only the system's File objects do.
const pathOf = (file) => (file instanceof File ? (webUtils ? webUtils.getPathForFile(file) : file.path) : '');

contextBridge.exposeInMainWorld('vyronDesktop', {
  pick: (kind) => ipcRenderer.invoke('vyron:pick', kind),
  add: (files) => ipcRenderer.invoke('vyron:add', Array.from(files).map(pathOf).filter(Boolean)),
  open: (id) => ipcRenderer.invoke('vyron:open', id),
  scan: () => ipcRenderer.invoke('vyron:scan'),
  installed: () => ipcRenderer.invoke('vyron:installed'),
  hide: () => ipcRenderer.invoke('vyron:hide'),
  show: () => ipcRenderer.invoke('vyron:show'),
  quit: () => ipcRenderer.invoke('vyron:quit'),
  close: () => ipcRenderer.invoke('vyron:close'),
  wake: () => ipcRenderer.invoke('vyron:wake'),
  state: (next) => ipcRenderer.invoke('vyron:state', next),
  startup: (on) => ipcRenderer.invoke('vyron:startup', on),
  resume: () => ipcRenderer.invoke('vyron:resume'),
  onCommand: (use) => {
    const listen = (_event, name, value) => use(name, value);
    ipcRenderer.on('vyron:command', listen);
    return () => ipcRenderer.removeListener('vyron:command', listen);
  },
  openWeb: (url) => ipcRenderer.invoke('vyron:web', url),
  browse: (text, lang) => ipcRenderer.invoke('vyron:browse', text, lang),
  fromLink: (link) => ipcRenderer.invoke('vyron:link', link),
  keep: (data) => ipcRenderer.invoke('vyron:keep', data),
  use: (action, data, style, source) => ipcRenderer.invoke('vyron:use', action, data, style, source),
  capture: (choice, options) => ipcRenderer.invoke('vyron:capture', choice, options),
  ref: (op) => ipcRenderer.invoke('vyron:ref', op),
  onPicture: (use) => {
    const listen = (_event, data, source) => use(data, source);
    ipcRenderer.on('vyron:picture', listen);
    return () => ipcRenderer.removeListener('vyron:picture', listen);
  },
  windows: process.platform === 'win32',
  desk: (action, lang) => ipcRenderer.invoke('vyron:desk', action, lang),
  reveal: (id) => ipcRenderer.invoke('vyron:reveal', id),
  system: (wanted) => ipcRenderer.invoke('vyron:system', wanted),
  media: (action) => ipcRenderer.invoke('vyron:media', action),
  cities: (name) => ipcRenderer.invoke('vyron:cities', name),
  sky: (lat, lon) => ipcRenderer.invoke('vyron:sky', lat, lon),
  backupSave: (text, kind) => ipcRenderer.invoke('vyron:backup-save', text, kind),
  backupList: () => ipcRenderer.invoke('vyron:backup-list'),
  backupRead: (name) => ipcRenderer.invoke('vyron:backup-read', name),
  update: (action, version) => ipcRenderer.invoke('vyron:update', action, version),
  displays: (choice) => ipcRenderer.invoke('vyron:displays', choice),
  awareness: (on) => ipcRenderer.invoke('vyron:awareness', on),
  zoom: (factor) => webFrame.setZoomFactor(Math.min(1.5, Math.max(1, Number(factor) || 1))),
});
