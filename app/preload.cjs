const { contextBridge, ipcRenderer } = require('electron')
// Only the program's own first page gets these. The page of the office has nothing but a web page's rights.
contextBridge.exposeInMainWorld('app', {
  state: () => ipcRenderer.invoke('state'),
  host: () => ipcRenderer.invoke('host'),
  look: (address) => ipcRenderer.invoke('look', address),
  trust: (address, code) => ipcRenderer.invoke('trust', address, code),
  open: () => ipcRenderer.invoke('open'),
  key: () => ipcRenderer.invoke('key'),
  leave: () => ipcRenderer.invoke('leave'),
  pick: (what) => ipcRenderer.invoke('pick', what),
  restore: (copy, key) => ipcRenderer.invoke('restore', copy, key),
  folder: () => ipcRenderer.invoke('folder'),
  guide: (name) => ipcRenderer.invoke('guide', name),
  login: (on) => ipcRenderer.invoke('login', on),
})
// The other way round the office's page tells one thing: whether it is light or dark.
if (location.protocol !== 'file:')
  addEventListener('DOMContentLoaded', () => {
    const root = document.documentElement,
      tell = () => root.dataset.look && ipcRenderer.send('look-is', root.dataset.look)
    new MutationObserver(tell).observe(root, { attributeFilter: ['data-look'] })
    tell()
  })
