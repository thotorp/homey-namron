'use strict';

const Homey = require('homey');

// Which switches stand in for which is stored on the replacement, as a list of these keys
const keyOf = device => JSON.stringify(device.getData());
const replacedBy = device => device.getStoreValue('replaces') || [];

module.exports = class SwitchDriver extends Homey.Driver {

  // Every switch whose flows this one runs: itself, and those it was put in place of.
  // A replacement can be replaced in turn, so the links are followed all the way.
  getTargets(device) {
    const targets = new Set([device]);
    for (const target of targets) {
      const keys = replacedBy(target);
      for (const other of this.getDevices()) if (keys.includes(keyOf(other))) targets.add(other);
    }
    return [...targets];
  }

  getReplacement(device) {
    return this.getDevices().find(other => replacedBy(other).includes(keyOf(device))) || null;
  }

  async setReplacement(device, replacement) {
    if (replacement === device) throw new Error('A switch cannot replace itself');
    const key = keyOf(device);
    if (replacement && !replacedBy(replacement).includes(key)) {
      await replacement.setStoreValue('replaces', [...replacedBy(replacement), key]);
    }
    for (const other of this.getDevices()) {
      if (other !== replacement && replacedBy(other).includes(key)) {
        await other.setStoreValue('replaces', replacedBy(other).filter(k => k !== key));
      }
    }
    if (replacement) await device.setAvailable();
  }

  getSwitches() {
    return this.getDevices().map(device => {
      const replacement = this.getReplacement(device);
      return {
        id: keyOf(device),
        model: this.id,
        name: device.getName(),
        battery: device.getStoreValue('batteryRead'),
        waiting: device.battery.asked,
        replacement: replacement && replacement.getName(),
      };
    });
  }

  findSwitch(id) {
    return this.getDevices().find(device => keyOf(device) === id);
  }

};

module.exports.keyOf = keyOf;
