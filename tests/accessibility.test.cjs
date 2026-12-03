const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/accessibility.js'), 'utf8');
const key = 'aacd3d_access';

function classList() {
  const values = new Set();
  return { contains: value => values.has(value), toggle(value, enabled) { enabled ? values.add(value) : values.delete(value); } };
}

function client({ saved, reduced = false, blocked = false } = {}) {
  const entries = new Map(saved === undefined ? [] : [[key, saved]]);
  const events = new EventTarget(), motion = new EventTarget(), properties = new Map();
  motion.matches = reduced;
  const localStorage = {
    getItem(name) { if (blocked) throw new Error('Access denied'); return entries.get(name) ?? null; },
    setItem(name, value) { if (blocked) throw new Error('Quota exceeded'); entries.set(name, value); },
    removeItem(name) { entries.delete(name); }
  };
  const document = {
    readyState: 'loading', addEventListener() {},
    body: { classList: classList() },
    documentElement: { classList: classList(), style: { setProperty(name, value) { properties.set(name, value); } } }
  };
  const context = { localStorage, document, Event, CustomEvent, console,
    matchMedia: () => motion,
    addEventListener: events.addEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events)
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, access: context.ACCESSIBILITY, localStorage, document, entries, properties, motion };
}

test('accessibility is applied before the application shell mounts', () => {
  const page = client({saved: JSON.stringify({scale:1.2, contrast:true, reduced:true, links:true})});
  assert.equal(page.properties.get('--font-scale'), 1.2);
  for (const name of ['high-contrast', 'reduced-motion', 'highlight-links', 'a11y-large-text']) assert.ok(page.document.body.classList.contains(name));
  assert.ok(page.document.documentElement.classList.contains('reduced-motion'));
});

test('updates persist normalized settings and remove every effect when reset', () => {
  const page = client();
  page.access.update({scale:4, contrast:true, reduced:true, links:true, unknown:true});
  assert.deepEqual(JSON.parse(page.entries.get(key)), {scale:1.3, contrast:true, reduced:true, links:true});
  page.access.update({scale:1, contrast:false, reduced:false, links:false});
  assert.equal(page.properties.get('--font-scale'), 1);
  for (const name of ['high-contrast', 'reduced-motion', 'highlight-links', 'a11y-large-text']) assert.equal(page.document.body.classList.contains(name), false);
  assert.equal(page.document.documentElement.classList.contains('reduced-motion'), false);
});

test('blocked storage and failed writes do not break controls or discard the latest choice', () => {
  const page = client({blocked:true});
  assert.doesNotThrow(() => page.access.update({contrast:true, scale:1.2}));
  page.access.update({links:true});
  assert.equal(page.access.preferences().contrast, true);
  assert.equal(page.access.preferences().links, true);
  assert.equal(page.properties.get('--font-scale'), 1.2);
  assert.ok(page.document.body.classList.contains('high-contrast'));
});

test('malformed values cannot set invalid sizes or accidentally enable settings', () => {
  for (const saved of ['broken', 'null', '[]', '{"scale":null,"contrast":"yes"}', '{"scale":"3","links":1}']) {
    const page = client({saved});
    assert.equal(page.access.preferences().scale, 1);
    assert.equal(page.access.preferences().contrast, false);
    assert.equal(page.access.preferences().links, false);
  }
});

test('settings and a storage clear synchronize across tabs', () => {
  const page = client();
  page.localStorage.setItem(key, JSON.stringify({scale:1.1, contrast:true}));
  page.context.dispatchEvent(Object.assign(new Event('storage'), {key}));
  assert.ok(page.document.body.classList.contains('high-contrast'));
  assert.equal(page.properties.get('--font-scale'), 1.1);
  page.localStorage.removeItem(key);
  page.context.dispatchEvent(Object.assign(new Event('storage'), {key:null}));
  assert.equal(page.document.body.classList.contains('high-contrast'), false);
  assert.equal(page.properties.get('--font-scale'), 1);
});

test('system reduced motion is followed until the user chooses a preference', () => {
  const page = client();
  page.motion.dispatchEvent(Object.assign(new Event('change'), {matches:true}));
  assert.equal(page.access.preferences().reduced, true);
  page.access.update({reduced:false});
  page.motion.dispatchEvent(Object.assign(new Event('change'), {matches:true}));
  assert.equal(page.access.preferences().reduced, false);
});

for (const filename of ['files3d.js', 'partner-viewer.js']) {
  test(filename + ' respects saved motion preferences and restores the previous rotation choice', () => {
    const page = client({saved:JSON.stringify({reduced:true})});
    const button = {classList:classList(), setAttribute(name,value){this[name]=value}};
    page.context.document.getElementById = () => button;
    page.context.APP = {library:[{}]};
    page.context.PARTNER = {models:{demo:{}}};
    const viewer = fs.readFileSync(path.join(root, 'js', filename), 'utf8').replace(/^import .*;\r?$/gm, '');
    vm.runInContext(viewer, page.context);
    assert.equal(vm.runInContext('autoRotate', page.context), false);
    vm.runInContext('controls={}; applyMotionPreference(true)', page.context);
    assert.equal(button.disabled, true);
    assert.equal(vm.runInContext('controls.enableDamping', page.context), false);
    vm.runInContext('applyMotionPreference(false)', page.context);
    assert.equal(button.disabled, false);
    assert.equal(vm.runInContext('autoRotate', page.context), true);
    vm.runInContext('autoRotate=false; applyMotionPreference(true); applyMotionPreference(false)', page.context);
    assert.equal(vm.runInContext('autoRotate', page.context), false);
  });
}
