'use strict';

// Just enough of the Homey SDK to run the real driver and device code.
const { EventEmitter } = require('events');
const Module = require('module');

const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'homey') return { App: class {}, Driver: class {}, Device: class {} };
  return load.call(this, request, ...rest);
};
const App = require('../app');
const manifest = require('../app.json');

const flush = async () => { for (let i = 0; i < 20; i++) await null; };

class Setup {

  constructor(model) {
    this.model = model;
    this.fired = [];
    this.devices = [];
    this.nodes = new Map();
    this.homey = {
      manifest,
      setInterval: (...args) => setInterval(...args),
      clearInterval: timer => clearInterval(timer),
      setTimeout: (...args) => setTimeout(...args),
      clearTimeout: timer => clearTimeout(timer),
      __: (key, tokens = {}) => key.split('.').reduce((o, k) => o[k], require('../locales/no.json')).replace(/__(\w+?)__/g, (all, name) => tokens[name]),
      flow: {
        getDeviceTriggerCard: id => ({
          registerRunListener: fn => { this.listeners = { ...this.listeners, [id]: fn }; },
          registerArgumentAutocompleteListener: (name, fn) => { this.autocomplete = fn; },
          trigger: async (device, tokens, state) => { this.fired.push({ device: device.name, id, state, tokens }); },
        }),
      },
      zwave: {
        getNode: async device => {
          const node = this.nodes.get(device);
          if (!node) throw new Error('Node not found');
          return node;
        },
      },
      i18n: { getLanguage: () => 'no' },
      clock: { getTimezone: () => 'America/New_York' },
    };
    this.homey.app = Object.assign(new App(), { homey: this.homey });
    const Driver = require(`../drivers/${model}/driver`);
    this.driver = Object.assign(new Driver(), { id: model, homey: this.homey, getDevices: () => this.devices });
  }

  async add(name, { node = true, answer = async () => ({ 'Battery Level (Raw)': [87] }), alarm = false } = {}) {
    const store = {};
    const device = Object.assign(new (require(`../drivers/${this.model}/device`))(), {
      name, homey: this.homey, driver: this.driver, values: {}, settings: {}, errors: [], available: null,
      getName: () => name,
      getData: () => ({ token: name }),
      getStoreValue: key => (key in store ? store[key] : null),
      setStoreValue: async (key, value) => { store[key] = value; },
      unsetStoreValue: async key => { delete store[key]; },
      hasCapability: id => id === 'measure_battery' || alarm,
      setAvailable: async () => { device.available = true; },
    });
    device.error = (...args) => device.errors.push(args.join(' '));
    device.setCapabilityValue = async (id, value) => { device.values[id] = value; };
    device.setSettings = async values => { Object.assign(device.settings, values); };
    if (node) {
      const fake = new EventEmitter();
      fake.reads = 0;
      fake.CommandClass = {
        COMMAND_CLASS_CENTRAL_SCENE: new EventEmitter(),
        COMMAND_CLASS_BATTERY: Object.assign(new EventEmitter(), { BATTERY_GET: () => { fake.reads++; return answer(); } }),
      };
      this.nodes.set(device, fake);
    }
    this.devices.push(device);
    await device.onInit();
    return device;
  }

  async press(device, scene, attribute = 'Key Pressed 1 time', sequence = (this.sequence = (this.sequence || 0) + 1)) {
    this.nodes.get(device).CommandClass.COMMAND_CLASS_CENTRAL_SCENE.emit('report', { name: 'CENTRAL_SCENE_NOTIFICATION' }, {
      'Sequence Number': sequence, 'Scene Number': scene, Properties1: { 'Key Attributes': attribute },
    });
    await flush();
  }

  async repair(device) {
    const handlers = {};
    const sent = [];
    await this.driver.onRepair({
      setHandler: (event, fn) => { handlers[event] = fn; },
      emit: async (event, data) => { sent.push([event, data]); },
    }, device);
    return { handlers, sent };
  }

}

async function setup(model = '4512714') {
  const s = new Setup(model);
  await s.homey.app.onInit();
  await s.driver.onInit();
  return s;
}

module.exports = { setup, flush };
