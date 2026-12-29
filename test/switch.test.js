'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { setup, flush } = require('./fakes');
const { MODELS } = require('../lib/scene');
const { parseBattery, shouldRead } = require('../lib/battery');
const manifest = require('../app.json');
const fs = require('node:fs');
const path = require('node:path');

// Cards that did not exist in the app this one replaces
const EXTRA = /^(dim_step|button_)/;
const ATTRIBUTES = [['Key Pressed 1 time', 0, 'pressed', ''], ['Key Released', 1, 'released', '_key_released'], ['Key Held Down', 2, 'held_down', '_key_held_down']];

// Runs a flow the way Homey does: the card fires, the run listener decides
const runs = (s, device, id, args) => Promise.all(s.fired
  .filter(f => f.device === device && f.id === id)
  .map(f => s.listeners[id](args, f.state))).then(r => r.filter(Boolean).length);

test('every button and mode starts exactly its own cards', async () => {
  for (let scene = 1; scene <= 8; scene++) {
    for (const [text, code, mode, suffix] of ATTRIBUTES) {
      for (const attribute of [text, code]) {
        const s = await setup();
        const a = await s.add('A');
        await s.press(a, scene, attribute);
        await a.onDeleted();
        const button = scene % 2 ? 'on' : 'off';
        const group = String(Math.ceil(scene / 2));
        assert.deepStrictEqual(s.fired.map(f => f.id).filter(id => !EXTRA.test(id)).sort(), [`4512714_${button}${suffix}`, `sr_${button}_button_mode_g4`]);
        for (const g of ['1', '2', '3', '4']) {
          assert.strictEqual(await runs(s, 'A', `4512714_${button}${suffix}`, { group: g }), g === group ? 1 : 0);
          for (const m of ['pressed', 'held_down', 'released']) {
            assert.strictEqual(await runs(s, 'A', `sr_${button}_button_mode_g4`, { group: g, mode: m }), g === group && m === mode ? 1 : 0);
          }
        }
      }
    }
  }
});

test('repeated notifications, double presses and unknown scenes start nothing extra', async () => {
  const s = await setup();
  const a = await s.add('A');
  await s.press(a, 1, 0, 7);
  await s.press(a, 1, 0, 7);
  await s.press(a, 9, 0, 8);
  await s.press(a, 1, 'Key Pressed 2 times', 9);
  assert.strictEqual(s.fired.length, 3);
});

test('battery reports', () => {
  assert.strictEqual(parseBattery({ 'Battery Level (Raw)': Buffer.from([65]) }), 65);
  assert.strictEqual(parseBattery({ 'Battery Level (Raw)': [0] }), 0);
  assert.strictEqual(parseBattery({ 'Battery Level (Raw)': [255] }), 1);
  assert.strictEqual(parseBattery({ 'Battery Level': 'battery low warning' }), 1);
  for (const bad of [null, undefined, {}, { 'Battery Level (Raw)': [] }, { 'Battery Level (Raw)': [101] }]) assert.strictEqual(parseBattery(bad), null);
});

test('battery is read at most twice a day, and retried sooner after a failure', () => {
  const h = 3600e3;
  const now = 1000 * h;
  assert.ok(shouldRead(now, {}));
  assert.ok(!shouldRead(now, { readAt: now - 11 * h }));
  assert.ok(shouldRead(now, { readAt: now - 12 * h }));
  assert.ok(!shouldRead(now, { triedAt: now - 5 * 60e3 }));
  assert.ok(shouldRead(now, { triedAt: now - 10 * 60e3 }));
  assert.ok(!shouldRead(now, { triedAt: now - 5 * h, pending: true }));
  assert.ok(shouldRead(now, { triedAt: now - 6 * h, pending: true }));
});

test('a press reads the battery once and shows when, in the local time zone', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 29, 2, 0) });
  const s = await setup();
  const a = await s.add('A', { alarm: true });
  await s.press(a, 1);
  await s.press(a, 2);
  assert.strictEqual(s.nodes.get(a).reads, 1);
  assert.deepStrictEqual(a.values, { measure_battery: 87, alarm_battery: false });
  assert.match(a.settings.battery_read, /87 %.*28\..*21[:.]00/);
});

test('a failed battery read never stops the buttons', async () => {
  const s = await setup();
  const a = await s.add('A', { answer: async () => { throw new Error('timeout'); } });
  await s.press(a, 1);
  await s.press(a, 2);
  assert.strictEqual(s.fired.length, 6);
  assert.deepStrictEqual(a.values, {});
});

test('a dropped switch keeps its flows through its replacement', async () => {
  const s = await setup();
  const old = await s.add('Old', { node: false });
  const fresh = await s.add('Fresh');
  const api = require('../api');
  const [oldId, freshId] = (await api.getSwitches({ homey: s.homey })).map(x => x.id);

  await s.press(fresh, 1);
  assert.strictEqual(await runs(s, 'Old', '4512714_on', { group: '1' }), 0);
  assert.deepStrictEqual(s.sent, [['press', { id: freshId, button: 'Gruppe 1: på' }], ['battery', { id: freshId, level: 87 }]]);

  const list = await api.replaceSwitch({ homey: s.homey, body: { id: oldId, by: freshId } });
  assert.deepStrictEqual(list.map(x => x.replacement), ['Fresh', null]);
  assert.strictEqual(old.available, true);
  await s.press(fresh, 8, 2);
  await fresh.onDeleted();
  assert.strictEqual(await runs(s, 'Old', 'sr_off_button_mode_g4', { group: '4', mode: 'held_down' }), 1);

  assert.deepStrictEqual((await api.replaceSwitch({ homey: s.homey, body: { id: oldId } })).map(x => x.replacement), [null, null]);
  s.fired = [];
  await s.press(fresh, 1);
  assert.deepStrictEqual([...new Set(s.fired.map(f => f.device))], ['Fresh']);
  for (const body of [{ id: 'x' }, { id: oldId, by: 'x' }, { id: oldId, by: oldId }]) await assert.rejects(api.replaceSwitch({ homey: s.homey, body }));
});

test('a second replacement takes over from the first', async () => {
  const s = await setup();
  const old = await s.add('Old', { node: false });
  const first = await s.add('First');
  const second = await s.add('Second');
  await s.driver.setReplacement(old, first);
  await s.driver.setReplacement(old, second);
  await s.press(first, 1);
  await s.press(second, 1);
  assert.strictEqual(await runs(s, 'Old', '4512714_on', { group: '1' }), 1);
  await assert.rejects(s.driver.setReplacement(old, old));
});

test('a replacement can be replaced, stand in for two, and never loops', async () => {
  const s = await setup();
  const [a, b, c] = [await s.add('A'), await s.add('B'), await s.add('C')];
  const fired = async device => {
    s.fired = [];
    await s.press(device, 1);
    return s.fired.filter(f => f.id === '4512714_on').map(f => f.device).sort().join('');
  };
  await s.driver.setReplacement(a, b);
  await s.driver.setReplacement(b, c);
  assert.strictEqual(await fired(c), 'ABC');
  await s.driver.setReplacement(a, c);
  assert.strictEqual(await fired(c), 'ABC');
  assert.strictEqual(await fired(b), 'B');
  await s.driver.setReplacement(c, a);
  assert.strictEqual(await fired(c), 'ABC');
  assert.strictEqual(await fired(a), 'ABC');
});

test('read all batteries leaves one request waiting until the switch wakes up', async () => {
  const api = require('../api');
  const s = await setup();
  const waiting = [];
  const a = await s.add('A', { answer: () => new Promise((resolve, reject) => waiting.push({ resolve, reject })) });
  const gone = await s.add('Gone', { node: false });
  const list = async () => (await api.getSwitches({ homey: s.homey })).map(x => [x.waiting, x.battery]);
  await api.askForBatteries({ homey: s.homey });
  await api.askForBatteries({ homey: s.homey });
  await s.press(a, 1);
  await s.press(a, 1);
  assert.strictEqual(waiting.length, 1);
  assert.strictEqual(gone.battery.asked, false);
  assert.deepStrictEqual(await list(), [[true, null], [false, null]]);

  waiting[0].reject(new Error('timeout'));
  await flush();
  assert.strictEqual(s.sent.at(-1)[0], 'batteryFailed');
  await s.press(a, 1);
  assert.strictEqual(waiting.length, 2);

  // Homey refuses the settings while the wake-up interval is 0. The level must still be shown.
  a.setSettings = async () => { throw new Error('Out Of Bounds: zw_wakeup_interval'); };
  waiting[1].resolve({ 'Battery Level (Raw)': [40] });
  await flush();
  assert.strictEqual(a.values.measure_battery, 40);
  const [[still, text]] = await list();
  assert.strictEqual(still, false);
  assert.match(text, /^40 % · /);
  assert.deepStrictEqual(s.sent.at(-1), ['battery', { id: '{"token":"A"}', level: 40 }]);
});

const dimSteps = s => s.fired.filter(f => f.id.startsWith('dim_step'));

test('every model starts the right cards, and only cards it has', async () => {
  const expected = {
    4512711: ['all_on', 'all_off', ...[1, 2, 3, 4].flatMap(g => [`on_button_mode_g4 ${g}`, `off_button_mode_g4 ${g}`]), 's1', 's2'],
    4512712: ['switch', 'brightness'],
    4512713: ['on', 'off', 'up', 'down'],
    4512714: [1, 2, 3, 4].flatMap(g => [`on_button_mode_g4 ${g}`, `off_button_mode_g4 ${g}`]),
    4512720: [1, 2].flatMap(g => [`on_button_mode_g2 ${g}`, `off_button_mode_g2 ${g}`]),
    4512774: [1, 2, 3, 4].flatMap(g => [`on_button_mode_g4 ${g}`, `off_button_mode_g4 ${g}`]),
  };
  assert.deepStrictEqual(Object.keys(expected), Object.keys(MODELS));
  assert.deepStrictEqual(manifest.drivers.map(d => d.id).sort(), Object.keys(MODELS));
  for (const [model, buttons] of Object.entries(expected)) {
    assert.strictEqual(MODELS[model].length, buttons.length);
    for (let i = 0; i < buttons.length; i++) {
      for (const [, code, mode] of ATTRIBUTES) {
        const s = await setup(model);
        const a = await s.add('A');
        await s.press(a, i + 1, code);
        await a.onDeleted();
        const [main] = s.fired;
        const [name, group] = buttons[i].split(' ');
        if (group) assert.deepStrictEqual([main.id, main.state.group], [`sr_${name}`, group]);
        else assert.ok(main.id.includes(name) || Object.values(main.state).includes(name), `${model} ${main.id} ${name}`);
        assert.strictEqual(main.state.mode, mode);
        for (const { id, state } of s.fired) {
          if (id.startsWith('button_')) continue;
          const card = manifest.flow.triggers.find(c => c.id === id);
          assert.match(card.args[0].filter, new RegExp(`(=|\\|)${model}(\\||$)`));
          for (const arg of card.args.slice(1)) assert.ok(arg.values.some(v => v.id === state[arg.name]), `${id} ${arg.name}`);
        }
      }
    }
  }
});

test('holding dims up or down until release', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
  const s = await setup();
  const a = await s.add('A');
  await s.press(a, 4, 2);
  t.mock.timers.tick(1000);
  assert.deepStrictEqual(dimSteps(s).map(f => [f.id, f.tokens.step, f.state.group]), Array(3).fill(['dim_step_g4', -0.1, '2']));
  assert.strictEqual(await runs(s, 'A', 'dim_step_g4', { group: '2' }), 3);
  assert.strictEqual(await runs(s, 'A', 'dim_step_g4', { group: '1' }), 0);
  await s.press(a, 4, 1);
  t.mock.timers.tick(5000);
  assert.strictEqual(dimSteps(s).length, 3);
  await s.press(a, 3, 2);
  assert.strictEqual(dimSteps(s).at(-1).tokens.step, 0.1);
});

test('repeated hold reports do not speed up, and a lost release stops by itself', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
  const s = await setup();
  const a = await s.add('A');
  for (let i = 0; i < 40; i++) {
    await s.press(a, 1, 2);
    t.mock.timers.tick(200);
  }
  assert.strictEqual(dimSteps(s).length, 11);
  t.mock.timers.tick(10000);
  assert.strictEqual(dimSteps(s).length, 11);
  await s.press(a, 1, 2);
  assert.strictEqual(dimSteps(s).length, 12);
});

test('a short press does not dim, and one brightness button alternates', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
  const s = await setup('4512712');
  const a = await s.add('A');
  await s.press(a, 2, 0);
  await s.press(a, 1, 2);
  assert.strictEqual(dimSteps(s).length, 0);
  for (const step of [0.1, -0.1, 0.1]) {
    await s.press(a, 2, 2);
    assert.strictEqual(dimSteps(s).at(-1).tokens.step, step);
    await s.press(a, 2, 1);
  }
});

test('two and three quick presses are told apart, per button', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'] });
  const s = await setup();
  const a = await s.add('A');
  const multi = async (scenes, gap = 300) => {
    s.fired = [];
    for (const scene of scenes) {
      await s.press(a, scene, 0);
      t.mock.timers.tick(gap);
    }
    t.mock.timers.tick(1000);
    return s.fired.filter(f => f.id === 'button_multi').map(f => `${f.state.button} ${f.state.times}`);
  };
  assert.deepStrictEqual(await multi([1]), []);
  assert.deepStrictEqual(await multi([1, 1]), ['1:on 2']);
  assert.strictEqual(await runs(s, 'A', 'button_multi', { button: { id: '1:on' }, times: '2' }), 1);
  assert.strictEqual(await runs(s, 'A', 'button_multi', { button: { id: '1:on' }, times: '3' }), 0);
  assert.strictEqual(await runs(s, 'A', 'button_multi', { button: { id: '1:off' }, times: '2' }), 0);
  assert.strictEqual(s.fired.filter(f => f.id === 'sr_on_button_mode_g4').length, 2);
  assert.deepStrictEqual(await multi([8, 8, 8]), ['4:off 3']);
  assert.deepStrictEqual(await multi([1, 2, 1, 2]), []);
  assert.deepStrictEqual(await multi([1, 1, 2]), ['1:on 2']);
  assert.deepStrictEqual(await multi([1, 1], 800), []);
});

test('the button list follows the model, and the any-button card says which', async () => {
  const s = await setup('4512711');
  const a = await s.add('A');
  const names = (await s.autocomplete('', { device: a })).map(b => b.name);
  assert.strictEqual(names.length, 12);
  assert.strictEqual(new Set(names).size, 12);
  assert.ok(names.includes('Gruppe 4: av'));
  assert.deepStrictEqual((await s.autocomplete('gruppe 2', { device: a })).map(b => b.id), ['2:on', '2:off']);
  await s.press(a, 12, 1);
  assert.deepStrictEqual(s.fired.at(-1).tokens, { group: 0, button: 's2', mode: 'released' });
});

test('a replacement dims for the old switch too', async () => {
  const s = await setup();
  const old = await s.add('Old', { node: false });
  const fresh = await s.add('Fresh');
  await s.driver.setReplacement(old, fresh);
  await s.press(fresh, 1, 2);
  await fresh.onDeleted();
  assert.strictEqual(await runs(s, 'Old', 'dim_step_g4', { group: '1' }), 1);
});

test('texts and files are complete', () => {
  const [en, no] = ['en', 'no'].map(l => require(`../locales/${l}.json`));
  const tokens = text => (text.match(/__\w+?__/g) || []).sort();
  for (const part of ['button', 'settings']) {
    assert.deepStrictEqual(Object.keys(en[part]), Object.keys(no[part]));
    for (const key of Object.keys(en[part])) assert.deepStrictEqual(tokens(en[part][key]), tokens(no[part][key]), key);
  }
  for (const { button } of Object.values(MODELS).flat()) assert.ok(en.button[button], button);
  const root = path.join(__dirname, '..');
  const page = fs.readFileSync(path.join(root, 'settings/index.html'), 'utf8');
  for (const [, key] of page.matchAll(/\bt\('(\w+)'/g)) assert.ok(en.settings[key], key);
  assert.deepStrictEqual(Object.keys(manifest.api), Object.keys(require('../api')));
  for (const { icon, images, zwave } of manifest.drivers) {
    for (const file of [icon, images.small, images.large, zwave.learnmode.image]) assert.ok(fs.existsSync(path.join(root, file)), file);
  }
});
