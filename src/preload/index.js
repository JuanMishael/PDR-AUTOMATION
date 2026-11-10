import { contextBridge, ipcRenderer, webUtils } from 'electron'

// Each subscription returns its own unsubscribe, because tabs run side by side: one screen's
// cleanup must not take another screen's listeners with it.
const subscribe = (channel) => (cb) => {
  const handler = (_, data) => cb(data)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('api', {
  // Runner. runKey is chosen by the screen that starts a run and comes back on every event for it.
  runProfile: (profileId, dataSetId = null, runKey = null) => ipcRenderer.invoke('runner:run', profileId, dataSetId, runKey),
  runScenario: (profileId, scenarioId, dataSetId = null, runKey = null) => ipcRenderer.invoke('runner:runScenario', { profileId, scenarioId, dataSetId, runKey }),
  stopRun: (runId) => ipcRenderer.invoke('runner:stop', runId),
  onRunStarted: subscribe('runner:started'),
  onRunLog: subscribe('runner:log'),
  onRunComplete: subscribe('runner:complete'),

  // Windows
  popOutHelp: (topic) => ipcRenderer.send('window:popOutHelp', topic),
  openInMainWindow: (to, ctx) => ipcRenderer.send('window:openInMain', to, ctx),
  onOpenPage: subscribe('window:openPage'),

  // Storage — Projects (folders grouping profiles)
  getProjects: () => ipcRenderer.invoke('storage:getProjects'),
  saveProject: (project) => ipcRenderer.invoke('storage:saveProject', project),
  deleteProject: (id) => ipcRenderer.invoke('storage:deleteProject', id),

  // Storage — Profiles
  getProfiles: (projectId) => ipcRenderer.invoke('storage:getProfiles', projectId),
  saveProfile: (profile) => ipcRenderer.invoke('storage:saveProfile', profile),
  deleteProfile: (id) => ipcRenderer.invoke('storage:deleteProfile', id),
  duplicateProfile: (profileId, newName) => ipcRenderer.invoke('storage:duplicateProfile', profileId, newName),
  copyProfileToProject: (profileId, targetProjectId) => ipcRenderer.invoke('storage:copyProfileToProject', profileId, targetProjectId),
  copyScenarios: (scenarioIds, targetProfileId) => ipcRenderer.invoke('storage:copyScenarios', scenarioIds, targetProfileId),

  // Storage — Scenarios
  getScenarios: (profileId) => ipcRenderer.invoke('storage:getScenarios', profileId),
  saveScenario: (scenario) => ipcRenderer.invoke('storage:saveScenario', scenario),
  deleteScenario: (id) => ipcRenderer.invoke('storage:deleteScenario', id),
  duplicateScenario: (id) => ipcRenderer.invoke('storage:duplicateScenario', id),
  reorderScenarios: (profileId, orderedIds) => ipcRenderer.invoke('storage:reorderScenarios', profileId, orderedIds),

  // Storage — Steps
  getSteps: (scenarioId) => ipcRenderer.invoke('storage:getSteps', scenarioId),
  saveStep: (step) => ipcRenderer.invoke('storage:saveStep', step),
  deleteStep: (id) => ipcRenderer.invoke('storage:deleteStep', id),
  reorderSteps: (scenarioId, orderedIds) => ipcRenderer.invoke('storage:reorderSteps', scenarioId, orderedIds),
  copySteps: (stepIds, targetScenarioId) => ipcRenderer.invoke('storage:copySteps', stepIds, targetScenarioId),

  // Storage — History
  getHistory: (profileId) => ipcRenderer.invoke('storage:getHistory', profileId),
  deleteHistory: (id) => ipcRenderer.invoke('storage:deleteHistory', id),
  clearHistory: (profileId) => ipcRenderer.invoke('storage:clearHistory', profileId),

  // API profiles — requests / variables / auth
  getApiRequests: (profileId) => ipcRenderer.invoke('storage:getApiRequests', profileId),
  saveApiRequest: (req) => ipcRenderer.invoke('storage:saveApiRequest', req),
  deleteApiRequest: (id) => ipcRenderer.invoke('storage:deleteApiRequest', id),
  reorderApiRequests: (profileId, orderedIds) => ipcRenderer.invoke('storage:reorderApiRequests', profileId, orderedIds),
  getApiVariables: (profileId) => ipcRenderer.invoke('storage:getApiVariables', profileId),
  saveApiVariable: (v) => ipcRenderer.invoke('storage:saveApiVariable', v),
  deleteApiVariable: (id) => ipcRenderer.invoke('storage:deleteApiVariable', id),
  getApiAuth: (profileId) => ipcRenderer.invoke('storage:getApiAuth', profileId),
  saveApiAuth: (auth) => ipcRenderer.invoke('storage:saveApiAuth', auth),
  // API execution
  sendApiRequest: (requestId, dataSetId = null) => ipcRenderer.invoke('api:send', requestId, dataSetId),
  resolveApiRequest: (requestId, dataSetId = null) => ipcRenderer.invoke('api:resolve', requestId, dataSetId),
  runApiCollection: (profileId, runKey = null) => ipcRenderer.invoke('api:runCollection', profileId, runKey),
  importWsdl: (profileId, wsdlUrl) => ipcRenderer.invoke('api:importWsdl', profileId, wsdlUrl),
  exportPostman: (profileId) => ipcRenderer.invoke('api:exportPostman', profileId),

  // Storage — Custom Steps
  getCustomSteps: () => ipcRenderer.invoke('storage:getCustomSteps'),
  saveCustomStep: (step) => ipcRenderer.invoke('storage:saveCustomStep', step),
  deleteCustomStep: (id) => ipcRenderer.invoke('storage:deleteCustomStep', id),

  // Reporter
  exportReport: (runId, format) => ipcRenderer.invoke('reporter:export', runId, format),
  exportSteps: (profileId, scenarioId) => ipcRenderer.invoke('reporter:exportSteps', profileId, scenarioId),
  openArtifact: (path) => ipcRenderer.invoke('reporter:openPath', path),
  openNetworkLog: (runId) => ipcRenderer.invoke('reporter:openNetwork', runId),

  // Selector tester — opts: { url, selector, browser, steps, baseUrl, runSteps }
  testSelector: (opts) => ipcRenderer.invoke('selector:test', opts),

  // Element picker — opts: { url, browser, steps, baseUrl, runSteps }
  pickElement: (opts) => ipcRenderer.invoke('picker:pick', opts),

  // Native (Android) picker — dumps the phone's current screen → { elements } or { error }
  nativePickElements: () => ipcRenderer.invoke('native:pickElements'),

  // Browser session — wipe the saved login shared by picker/recorder/selector test
  clearBrowserSession: () => ipcRenderer.invoke('session:clear'),

  // Recorder — opts: { url, browser, steps, baseUrl, runSteps }; resolves when stopped
  startRecording: (opts) => ipcRenderer.invoke('recorder:start', opts),
  onRecorderStep: (cb) => ipcRenderer.on('recorder:step', (_, data) => cb(data)),
  offRecorderStep: () => ipcRenderer.removeAllListeners('recorder:step'),
  onRecorderNotice: (cb) => ipcRenderer.on('recorder:notice', (_, msg) => cb(msg)),
  offRecorderNotice: () => ipcRenderer.removeAllListeners('recorder:notice'),

  // Reference images for Assert Map Changed. getPathForFile is the only way to a dropped file's
  // real path — File.path was removed from the web File object in Electron 32.
  pathForFile: (file) => webUtils.getPathForFile(file),
  saveBaselineImage: (srcPath) => ipcRenderer.invoke('baseline:save', srcPath),
  pickBaselineImage: () => ipcRenderer.invoke('baseline:pick'),
  readBaselineImage: (path) => ipcRenderer.invoke('baseline:read', path),

  // Storage — Test Data Library
  getCollections: () => ipcRenderer.invoke('data:getCollections'),
  saveCollection: (collection) => ipcRenderer.invoke('data:saveCollection', collection),
  deleteCollection: (id) => ipcRenderer.invoke('data:deleteCollection', id),
  saveField: (field) => ipcRenderer.invoke('data:saveField', field),
  deleteField: (id) => ipcRenderer.invoke('data:deleteField', id),
  saveDataSet: (set) => ipcRenderer.invoke('data:saveSet', set),
  deleteDataSet: (id) => ipcRenderer.invoke('data:deleteSet', id),
  exportCollection: (id, format) => ipcRenderer.invoke('data:exportCollection', id, format),
  importCollection: () => ipcRenderer.invoke('data:importCollection'),

  // Profile portability — share a whole profile (scenarios + steps + referenced test data)
  exportProfile: (profileId) => ipcRenderer.invoke('transfer:exportProfile', profileId),
  importProfile: (projectId) => ipcRenderer.invoke('transfer:importProfile', projectId),
  // Project portability — share a whole project (all its profiles + deduped test data)
  exportProject: (projectId) => ipcRenderer.invoke('transfer:exportProject', projectId),
  importProject: () => ipcRenderer.invoke('transfer:importProject'),

  // Re-assert keyboard focus on the app window (e.g. after a native confirm/alert that
  // otherwise leaves Electron's inputs dead until the window is manually re-activated).
  refocus: () => ipcRenderer.send('window:refocus'),

  // Health
  checkHealth: () => ipcRenderer.invoke('health:check'),

  // Settings
  getSettings: () => ipcRenderer.invoke('storage:getSettings'),
  saveSettings: (settings) => ipcRenderer.invoke('storage:saveSettings', settings)
})
