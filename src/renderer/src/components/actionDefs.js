export const ACTION_DEFS = {
  // --- Navigation ---
  navigate: {
    label: 'Navigate', category: 'Navigation', help: "Open a page. A short path like /login uses the profile's Base URL.",
    summary: p => p.url,
    params: [
      { key: 'url', label: 'URL (relative or absolute)', placeholder: '/login or https://...' },
      { key: 'waitUntil', label: 'Wait until', type: 'select',
        options: ['domcontentloaded', 'load', 'networkidle', 'commit'], default: 'domcontentloaded' },
      { key: 'navTimeout', label: 'Nav timeout (ms)', type: 'number', placeholder: 'blank = profile default (e.g. 30000)' }
    ]
  },
  reload: { label: 'Reload Page', category: 'Navigation', help: 'Refresh the current page.', params: [] },
  goBack: { label: 'Go Back', category: 'Navigation', help: "Same as the browser's Back button.", params: [] },
  goForward: { label: 'Go Forward', category: 'Navigation', help: "Same as the browser's Forward button.", params: [] },
  waitForUrl: {
    label: 'Wait for URL', category: 'Navigation', help: 'Pause until the page address matches, for example after a redirect.',
    summary: p => p.pattern,
    params: [{ key: 'pattern', label: 'URL Pattern (string or regex)', placeholder: '/dashboard' }]
  },

  // --- Interaction ---
  click: {
    label: 'Click', category: 'Interaction', help: 'Click a button, link, or anything else on the page.',
    summary: p => p.selector,
    params: [
      { key: 'selector', label: 'Selector (CSS or text)', placeholder: '#submit-btn or text=Login' },
      { key: 'selector2', label: 'Alt Selector (fallback)', placeholder: 'button.login-btn (optional)' },
      { key: 'waitBefore', label: 'Wait before click (ms)', placeholder: '0 — e.g. 500 for modal animations', type: 'number' },
      { key: 'force', label: 'Force click (skip visible/stable checks)', type: 'boolean' },
      { key: 'dispatch', label: 'Dispatch DOM event (stubborn JS toggles / hidden menus)', type: 'boolean' }
    ]
  },
  dblclick: {
    label: 'Double Click', category: 'Interaction', help: 'Double-click an element.',
    summary: p => p.selector,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '.item' },
      { key: 'selector2', label: 'Alt Selector (fallback)', placeholder: 'optional fallback' },
      { key: 'waitBefore', label: 'Wait before click (ms)', placeholder: '0 — e.g. 500 for modal animations', type: 'number' },
      { key: 'force', label: 'Force click (skip visible/stable checks)', type: 'boolean' },
      { key: 'dispatch', label: 'Dispatch DOM event (stubborn JS toggles / hidden menus)', type: 'boolean' }
    ]
  },
  rightClick: {
    label: 'Right Click', category: 'Interaction', help: 'Right-click an element, for example to open its menu.',
    summary: p => p.selector,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '.item' },
      { key: 'selector2', label: 'Alt Selector (fallback)', placeholder: 'optional fallback' },
      { key: 'waitBefore', label: 'Wait before click (ms)', placeholder: '0 — e.g. 500 for modal animations', type: 'number' },
      { key: 'force', label: 'Force click (skip visible/stable checks)', type: 'boolean' }
    ]
  },
  hover: {
    label: 'Hover', category: 'Interaction', help: 'Move the mouse over an element, for menus that open on hover.',
    summary: p => p.selector,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '.menu-item' },
      { key: 'selector2', label: 'Alt Selector (fallback)', placeholder: 'optional fallback' }
    ]
  },
  focus: {
    label: 'Focus', category: 'Interaction', help: 'Put the cursor in a field without typing.',
    params: [{ key: 'selector', label: 'Selector', placeholder: '#input-field' }]
  },
  selectOption: {
    label: 'Select Option', category: 'Interaction', help: 'Choose an item in a dropdown, by its value or the text shown.',
    summary: p => `${p.selector} → ${p.value}`,
    params: [
      { key: 'selector', label: 'Selector', placeholder: 'select#region' },
      { key: 'value', label: 'Option Value or Label', placeholder: 'NCR' }
    ]
  },
  setCheckbox: {
    label: 'Set Checkbox', category: 'Interaction', help: 'Make sure a checkbox ends up ticked or unticked, whatever it started as.',
    summary: p => `${p.selector} → ${p.checked === false ? 'unchecked' : 'checked'}`,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#agree-checkbox' },
      { key: 'checked', label: 'Should end up checked?', type: 'boolean', default: true },
      { key: 'waitBefore', label: 'Wait before (ms)', placeholder: '0 — e.g. 500 for modal animations', type: 'number' }
    ]
  },
  fill: {
    label: 'Fill Input', category: 'Interaction', help: 'Enter a value in a field all at once. Use this for most inputs.',
    summary: p => `${p.selector} = "${p.value}"`,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#username' },
      { key: 'value', label: 'Value to fill', placeholder: 'testuser@example.com' }
    ]
  },
  type: {
    label: 'Type (with delay)', category: 'Interaction', help: 'Type one key at a time, for boxes that react to each key press.',
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#search' },
      { key: 'value', label: 'Text to type', placeholder: 'search query' },
      { key: 'delay', label: 'Delay between keystrokes (ms)', type: 'number', placeholder: '50' }
    ]
  },
  clearInput: {
    label: 'Clear Input', category: 'Interaction', help: 'Empty a field.',
    params: [{ key: 'selector', label: 'Selector', placeholder: '#input' }]
  },
  pressKey: {
    label: 'Press Key', category: 'Interaction', help: 'Press a keyboard key such as Enter, Tab, or Escape.',
    summary: p => `${p.key} on ${p.selector || 'body'}`,
    params: [
      { key: 'selector', label: 'Selector (leave blank for body)', placeholder: '#input (optional)' },
      { key: 'key', label: 'Key', placeholder: 'Enter, Tab, Escape, ArrowDown…' }
    ]
  },
  uploadFile: {
    label: 'Upload File', category: 'Interaction', help: 'Attach a file to an upload field without opening the Windows file dialog.',
    summary: p => p.filePath ? `${p.trigger ? `via ${p.trigger}` : p.selector} ← ${p.filePath}` : (p.trigger || p.selector),
    params: [
      { key: 'selector', label: 'File input selector — the hidden <input type=file>, NOT the read-only display box', placeholder: 'input[type=file]' },
      { key: 'filePath', label: 'Absolute File Path', placeholder: 'C:\\Users\\user\\file.csv' },
      { key: 'trigger', label: 'OR — Upload/Browse button that opens the file dialog (use when there is no file input to target)', placeholder: '#BIMSBUfileUpload (optional)' }
    ]
  },
  dragAndDrop: {
    label: 'Drag & Drop', category: 'Interaction', help: 'Drag one element and drop it onto another.',
    params: [
      { key: 'source', label: 'Source Selector', placeholder: '.drag-item' },
      { key: 'target', label: 'Target Selector', placeholder: '.drop-zone' }
    ]
  },

  // --- Mouse / Map ---
  clickAt: {
    label: 'Click at Position', category: 'Mouse', help: "Click an exact spot, counted in pixels from the element's top-left corner.",
    summary: p => `${p.selector || 'page'} @ (${p.x || 0}, ${p.y || 0})`,
    params: [
      { key: 'selector', label: 'Selector (blank = whole page)', placeholder: 'canvas#map (optional)' },
      { key: 'x', label: 'X — px from element left', type: 'number', placeholder: '0', varOk: true },
      { key: 'y', label: 'Y — px from element top', type: 'number', placeholder: '0', varOk: true }
    ]
  },
  dragByOffset: {
    label: 'Drag by Offset', category: 'Mouse', help: 'Grab an element and move it a set distance, such as sliding a panel.',
    summary: p => `${p.selector || '?'} by (${p.dx || 0}, ${p.dy || 0})`,
    params: [
      { key: 'selector', label: 'Handle to grab', placeholder: '.modal-header' },
      { key: 'dx', label: 'Move X — px (− = left)', type: 'number', placeholder: '-300' },
      { key: 'dy', label: 'Move Y — px (− = up)', type: 'number', placeholder: '0' },
      { key: 'x', label: 'Grab X within element (blank = center)', type: 'number', placeholder: 'center' },
      { key: 'y', label: 'Grab Y within element (blank = center)', type: 'number', placeholder: 'center' }
    ]
  },
  zoom: {
    label: 'Zoom / Scroll Wheel', category: 'Mouse', help: 'Turn the mouse wheel over an element. A map zooms around the cursor.',
    summary: p => `${p.selector || 'page'} ${(Number(p.deltaY) || -100) < 0 ? 'in' : 'out'} ×${p.times || 1}`,
    params: [
      { key: 'selector', label: 'Hover target (the map)', placeholder: 'canvas#map' },
      { key: 'deltaY', label: 'Wheel delta (− = zoom in)', type: 'number', placeholder: '-100' },
      { key: 'times', label: 'Repeat', type: 'number', placeholder: '1' }
    ]
  },
  // GIS map actions — talk to the live OpenLayers map (window.map) instead of guessing
  // pixels. pinCoordinate projects an exact lat/lng to its pixel and clicks it; mapZoom
  // drives the view API so it zooms about the CENTRE, not the cursor (unlike a scroll wheel).
  pinCoordinate: {
    label: 'Pin Coordinate (lat/lng)', category: 'Mouse', help: 'Click an exact latitude and longitude on the live map.',
    summary: p => `${p.lat ?? '?'}, ${p.lng ?? '?'}${p.zoom ? ` @ z${p.zoom}` : ''}`,
    params: [
      { key: 'lat', label: 'Latitude', type: 'number', placeholder: '14.3294' },
      { key: 'lng', label: 'Longitude', type: 'number', placeholder: '120.9367' },
      { key: 'zoom', label: 'Zoom level when recentering (blank = keep current)', type: 'number', placeholder: '18' },
      { key: 'recenter', label: 'Recenter map to this coordinate first (recommended)', type: 'boolean', default: true },
      { key: 'mapVar', label: 'Map global name (advanced)', placeholder: 'map' }
    ]
  },
  mapZoom: {
    label: 'Map Zoom (level)', category: 'Mouse', help: 'Set the map to a zoom level, or step in and out, around the middle of the map.',
    summary: p => (p.zoom != null && p.zoom !== '') ? `level ${p.zoom}` : `${Number(p.delta) >= 0 ? '+' : ''}${p.delta || 0} step`,
    params: [
      { key: 'zoom', label: 'Zoom to level (absolute, e.g. 18)', type: 'number', placeholder: '18' },
      { key: 'delta', label: 'OR step relative (− = out)', type: 'number', placeholder: '+1 / -1' },
      { key: 'lat', label: 'Anchor latitude (optional — recenters here)', type: 'number', placeholder: '14.3294' },
      { key: 'lng', label: 'Anchor longitude (optional)', type: 'number', placeholder: '120.9367' },
      { key: 'mapVar', label: 'Map global name (advanced)', placeholder: 'map' }
    ]
  },

  // --- Assertions ---
  assertVisible: {
    label: 'Assert Visible', category: 'Assertions', help: 'Pass only if the element is showing.',
    summary: p => p.selector,
    params: [{ key: 'selector', label: 'Selector', placeholder: '.success-message' }]
  },
  assertHidden: {
    label: 'Assert Hidden', category: 'Assertions', help: 'Pass only if the element is not showing, such as an error that should be gone.',
    params: [{ key: 'selector', label: 'Selector', placeholder: '.error-banner' }]
  },
  assertText: {
    label: 'Assert Text', category: 'Assertions', help: 'Pass only if the element contains this text.',
    summary: p => `"${p.text}" in ${p.selector}`,
    params: [
      { key: 'selector', label: 'Selector', placeholder: 'h1' },
      { key: 'text', label: 'Expected Text', placeholder: 'Welcome back' },
      { key: 'exact', label: 'Exact match?', type: 'boolean' },
      { key: 'timeout', label: 'Max wait (ms)', type: 'number', placeholder: 'blank = 5000; raise for slow/transient toasts' }
    ]
  },
  assertValue: {
    label: 'Assert Input Value', category: 'Assertions', help: 'Pass only if a field holds this value.',
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#username' },
      { key: 'value', label: 'Expected Value', placeholder: 'admin' }
    ]
  },
  assertUrl: {
    label: 'Assert URL', category: 'Assertions', help: 'Pass only if the page address matches.',
    summary: p => p.pattern,
    params: [{ key: 'pattern', label: 'URL Pattern', placeholder: '/dashboard' }]
  },
  assertTitle: {
    label: 'Assert Page Title', category: 'Assertions', help: "Pass only if the page's title, the text on the browser tab, matches.",
    params: [{ key: 'pattern', label: 'Title Pattern', placeholder: 'My App' }]
  },
  assertEnabled: {
    label: 'Assert Enabled/Disabled', category: 'Assertions', help: 'Pass only if a button or field is enabled, or disabled if you set it to.',
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#submit' },
      { key: 'enabled', label: 'Should be enabled?', type: 'boolean', default: true }
    ]
  },
  assertChecked: {
    label: 'Assert Checked', category: 'Assertions', help: 'Pass only if a checkbox is ticked, or unticked if you set it to.',
    params: [
      { key: 'selector', label: 'Selector', placeholder: '#agree-checkbox' },
      { key: 'checked', label: 'Should be checked?', type: 'boolean', default: true }
    ]
  },
  // The layer-tree check. Use this one for a toggle: switching a layer off and back on usually
  // fires no request at all (cached tiles, identical URL), so assertRequest goes silent on exactly
  // the interaction being tested. Reads the live map instead. Name it however the app's tree does —
  // title, LAYERNAME, LAYERID, or a WMS LAYERS entry all match, and a failure lists what IS there.
  assertMapLayer: {
    label: 'Assert Map Layer', category: 'Assertions', help: 'Pass only if a named layer is actually drawing on the live map, or is off as expected.',
    summary: p => `${p.layer || '?'} ${p.visible === false ? 'off' : 'on'}`,
    params: [
      { key: 'layer', label: 'Layer or group name', placeholder: 'LCP — copy it exactly as the layer tree shows it' },
      { key: 'visible', label: 'Should be showing on the map', type: 'boolean', default: true },
      { key: 'mapVar', label: 'Map global name (advanced)', placeholder: 'map' }
    ]
  },
  // The pixel check — the only one that looks at what the tester looks at. Use it when the layer is
  // in the tree and the tiles came back 200 but you still want proof something DREW.
  // Compares a box on the map, not the page: the sidebar and the checkbox just ticked are pixel
  // changes that say nothing about the layer, and map furniture (zoom buttons, scale bar,
  // attribution) sits at the edges — hence the centre box by default.
  // Only meaningful when the toggle is the ONLY thing that changed between two captures. A zoom in
  // between repaints everything and passes for the wrong reason; use Assert Map Layer for that.
  assertMapChanged: {
    label: 'Assert Map Changed', category: 'Assertions', help: 'Compare a box on the map with an earlier picture, to prove something drew.',
    summary: p => `${p.region || 'centre'} box ${p.expect === 'same' ? 'same as' : 'differs from'} ${p.refImage ? 'reference image' : 'previous capture'}`,
    params: [
      { key: 'selector', label: 'Map element', placeholder: '#map' },
      { key: 'region', label: 'Which part of the map to watch', type: 'select',
        options: ['centre', 'top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right', 'whole map'], default: 'centre' },
      { key: 'boxW', label: 'Box width (px) — blank = a third of the map', type: 'number', placeholder: '400' },
      { key: 'boxH', label: 'Box height (px) — blank = a third of the map', type: 'number', placeholder: '400' },
      // No "compare against" switch: an image here IS the instruction to compare against it, and
      // an empty box means the previous capture. Every run writes its capture to step-N-map.png,
      // so making a reference is dragging that file in — the crop then always matches.
      { key: 'refImage', label: 'Reference image — drop a step-N-map.png from a good run', type: 'image',
        placeholder: 'Drop a reference image here, or click to browse' },
      { key: 'expect', label: 'Result must be', type: 'select', options: ['changed', 'same'], default: 'changed' },
      { key: 'threshold', label: '% of the box that must differ (blank = 2%, or 0.5% for "same")', type: 'number', placeholder: '2' }
    ]
  },
  // For things that never land in the DOM — a map layer, a tile service, a background save.
  // A map draws on canvas, so no selector can prove the layer arrived; the request behind it can.
  // Checks the RESPONSE TYPE, not just the status: a WMS server returns 200 with an XML error
  // body when a layer is wrong or the token expired, which a status check reads as success.
  assertRequest: {
    label: 'Assert Request Succeeded', category: 'Assertions', help: 'Pass only if a background request returned the right kind of response.',
    summary: p => `${p.urlContains || '?'} → ${p.expect || 'image'}`,
    params: [
      { key: 'urlContains', label: 'Request URL contains', placeholder: 'GetMap' },
      { key: 'expect', label: 'Response must be', type: 'select', options: ['image', 'json', 'any'], default: 'image' },
      { key: 'minCount', label: 'Minimum matching requests', type: 'number', placeholder: '1' }
    ]
  },

  // --- Waits ---
  waitForSelector: {
    label: 'Wait for Element', category: 'Waits', help: 'Pause until an element appears or goes away.',
    summary: p => p.selector,
    params: [
      { key: 'selector', label: 'Selector', placeholder: '.loading-spinner' },
      { key: 'state', label: 'State', type: 'select', options: ['visible', 'hidden', 'attached', 'detached'], default: 'visible' }
    ]
  },
  waitForTimeout: {
    label: 'Wait (ms)', category: 'Waits', help: 'Pause for a set time. Use it only when nothing else shows the page is ready.',
    summary: p => `${p.ms}ms`,
    params: [{ key: 'ms', label: 'Milliseconds', type: 'number', placeholder: '2000' }]
  },
  waitForNetworkIdle: {
    label: 'Wait for Network Idle', category: 'Waits', help: 'Pause until the page stops loading data. Avoid on maps and live screens.',
    params: []
  },

  // --- Group / Loop ---
  // groupStart..groupEnd wrap a range of steps into a named, collapsible block. If "repeat"
  // is on, the body repeats once per data set in the chosen collection+group (each iteration
  // resolving that set's {{tokens}}). Usually created via "⊞ Group" on selected steps.
  // Rendered specially in CanvasStep. (loopStart/loopEnd kept as repeat-group aliases.)
  groupStart: {
    label: 'Group start', category: 'Flow', help: 'Wrap steps in a named block, which can repeat once per row of test data.',
    summary: p => (p.label || 'Group') + (p.repeat ? ` · repeats ${p.group || 'positive'} sets` : ''),
    params: [
      { key: 'repeat', label: 'Repeat for each data set', type: 'boolean' },
      { key: 'collectionId', label: 'Collection', placeholder: 'pick a data collection' },
      { key: 'group', label: 'Group', type: 'select', options: ['positive', 'negative', 'edge', 'all'], default: 'positive' }
    ]
  },
  // groupEnd is hidden from the palette (groups are added as a balanced pair via groupStart
  // or the "⊞ Group" button) so a stray, un-paired end can't be created from the menu.
  groupEnd: { label: 'Group end', category: 'Flow', hidden: true, params: [] },

  // ifStart..ifEnd wrap steps that run only when a live condition holds; an optional elseStart
  // splits then/else. The condition is evaluated at RUN time (unlike groups, which expand
  // statically), rendered specially in CanvasStep. Added as a balanced pair from the palette.
  ifStart: {
    label: 'If (condition)', category: 'Flow', help: 'Run some steps only when a condition is true, such as a popup showing.',
    summary: p => condSummary(p.cond),
    params: []   // custom condition editor rendered in CanvasStep
  },
  elseStart: { label: 'Else', category: 'Flow', hidden: true, params: [] },
  ifEnd: { label: 'End If', category: 'Flow', hidden: true, params: [] },

  // --- Util ---
  screenshot: {
    label: 'Take Screenshot', category: 'Util', help: 'Save a picture of the page to a file you choose.',
    params: [
      { key: 'path', label: 'Save Path', placeholder: 'C:\\screenshots\\step.png' },
      { key: 'fullPage', label: 'Full page?', type: 'boolean' }
    ]
  },
  executeScript: {
    label: 'Execute JS', category: 'Util', help: 'Run JavaScript inside the page. For testers comfortable with code.',
    params: [{ key: 'script', label: 'JavaScript Expression', type: 'textarea', lang: 'js', placeholder: '() => document.title' }]
  },

  // --- Variables ---
  // Read a value off the page and reuse it later as {{var.name}} — the copy/paste a tester
  // otherwise does by hand (order number, generated ID, a total). Run-scoped, never saved.
  captureValue: {
    label: 'Capture Value', category: 'Variables', help: 'Read something off the page and reuse it later as {{var.name}}.',
    summary: p => `{{var.${p.name || 'name'}}} ← ${p.from || 'text'}${p.selector ? ` of ${p.selector}` : ''}`,
    params: [
      { key: 'name', label: 'Variable name', placeholder: 'orderId — then use {{var.orderId}} in later steps' },
      { key: 'from', label: 'Take the', type: 'select', options: ['text', 'value', 'attribute', 'url', 'js'], default: 'text' },
      { key: 'selector', label: 'Selector', placeholder: '.order-number  (not needed for url/js)' },
      { key: 'selector2', label: 'Alt Selector (fallback)', placeholder: 'optional fallback' },
      { key: 'attr', label: 'Attribute name (for "attribute")', placeholder: 'data-id' },
      { key: 'script', label: 'JS expression (for "js")', type: 'textarea', lang: 'js', placeholder: '() => document.title' }
    ]
  },
  runScript: {
    label: 'Custom Code (advanced)', category: 'Variables', help: 'Write your own Playwright code, for the one step nothing else can do.',
    summary: p => (p.code || '').split('\n')[0].slice(0, 60) || 'custom Playwright code',
    params: [
      { key: 'code', label: 'Playwright code — page, context, expect, vars in scope', type: 'textarea', lang: 'js',
        placeholder: "vars.orderId = await page.locator('.order-no').innerText()" }
    ]
  },

  // --- Notes ---
  // A free-text note for human readers. Does nothing at run time (emits a // comment line).
  comment: {
    label: 'Comment', category: 'Util', help: 'A note for people reading the test. It does nothing when the test runs.', platform: 'any',
    summary: p => p.text || '',
    params: [{ key: 'text', label: 'Note', type: 'textarea', placeholder: 'Note for readers — ignored when running' }]
  },

  // ═══ Native Android (platform:'android') — driven via Appium, not the browser. Selector is a
  // strategy + locator; key is `locator` (NOT `selector`) so the web element-picker stays off. ═══
  tapEl: {
    label: 'Tap', category: 'Interaction', help: 'Tap an element on the phone screen.', platform: 'android',
    summary: p => `${p.strategy || 'accessibility id'}: ${p.locator}`,
    params: [
      { key: 'strategy', label: 'Find by', type: 'select', options: ['accessibility id', 'id', 'xpath', 'uiautomator', 'text'], default: 'accessibility id' },
      { key: 'locator', label: 'Locator', placeholder: 'Search settings  /  com.app:id/btn  /  //android.widget.Button' },
      { key: 'timeout', label: 'Max wait (ms)', type: 'number', placeholder: 'blank = profile default' }
    ]
  },
  typeText: {
    label: 'Type Text', category: 'Interaction', help: 'Type into a field on the phone.', platform: 'android',
    summary: p => `${p.locator} = "${p.value}"`,
    params: [
      { key: 'strategy', label: 'Find by', type: 'select', options: ['accessibility id', 'id', 'xpath', 'uiautomator', 'text'], default: 'accessibility id' },
      { key: 'locator', label: 'Locator', placeholder: 'com.app:id/search' },
      { key: 'value', label: 'Text to type', placeholder: 'hello' },
      { key: 'clearFirst', label: 'Clear field first?', type: 'boolean' }
    ]
  },
  pressBack: { label: 'Press Back', category: 'Interaction', help: "Press the phone's Back button.", platform: 'android', params: [] },
  assertVisibleEl: {
    label: 'Assert Visible', category: 'Assertions', help: 'Pass only if the element is on the phone screen.', platform: 'android',
    summary: p => `${p.strategy || 'accessibility id'}: ${p.locator}`,
    params: [
      { key: 'strategy', label: 'Find by', type: 'select', options: ['accessibility id', 'id', 'xpath', 'uiautomator', 'text'], default: 'accessibility id' },
      { key: 'locator', label: 'Locator', placeholder: 'Wi‑Fi' },
      { key: 'timeout', label: 'Max wait (ms)', type: 'number', placeholder: 'blank = profile default' }
    ]
  },
  assertTextEl: {
    label: 'Assert Text', category: 'Assertions', help: "Pass only if the element's text matches.", platform: 'android',
    summary: p => `"${p.text}" in ${p.locator}`,
    params: [
      { key: 'strategy', label: 'Find by', type: 'select', options: ['accessibility id', 'id', 'xpath', 'uiautomator', 'text'], default: 'accessibility id' },
      { key: 'locator', label: 'Locator', placeholder: 'com.app:id/title' },
      { key: 'text', label: 'Expected text', placeholder: 'Welcome' },
      { key: 'exact', label: 'Exact match?', type: 'boolean' },
      { key: 'timeout', label: 'Max wait (ms)', type: 'number', placeholder: 'blank = profile default' }
    ]
  },
  waitMs: {
    label: 'Wait (ms)', category: 'Waits', help: 'Pause for a set time.', platform: 'android',
    summary: p => `${p.ms}ms`,
    params: [{ key: 'ms', label: 'Milliseconds', type: 'number', placeholder: '1000' }]
  },
  screenshotEl: { label: 'Take Screenshot', category: 'Util', help: 'Save a picture of the phone screen.', platform: 'android', params: [] }
}

// Human-readable one-liner for an If-block's condition (used in the collapsed summary).
export function condSummary(cond) {
  if (!cond || !cond.type) return 'set a condition'
  const not = cond.negate ? 'NOT ' : ''
  const tgt = cond.selector || cond.expected || ''
  const withExp = ['text', 'value', 'url', 'title'].includes(cond.type) && cond.expected
    ? ` "${cond.expected}"` : ''
  return `${not}${cond.type}: ${tgt}${withExp}`.trim()
}

export const ACTION_CATEGORIES = ['Navigation', 'Interaction', 'Mouse', 'Assertions', 'Waits', 'Flow', 'Variables', 'Util']

// platform: web actions have none (default 'web'); 'android' shows only for android profiles;
// 'any' (e.g. Comment) shows for both. Filtered per-profile in the builder palette.
export function actionsForPlatform(platform) {
  return ACTION_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = Object.entries(ACTION_DEFS)
      .filter(([, def]) => def.category === cat && !def.hidden
        && (def.platform === 'any' || (def.platform || 'web') === platform))
      .map(([key, def]) => ({ key, ...def }))
    return acc
  }, {})
}

// Back-compat default (web) for existing importers.
export const ACTIONS_BY_CATEGORY = actionsForPlatform('web')
