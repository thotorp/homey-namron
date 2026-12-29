'use strict';

const { EventEmitter } = require('events');
const Homey = require('homey');

const keyOf = device => JSON.stringify(device.getData());
const replacedBy = device => device.getStoreValue('replaces') || [];

module.exports = class SwitchDriver extends Homey.Driver {

  async onInit() {
    this.presses = new EventEmitter();
    this.presses.setMaxListeners(0);
  }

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

  async onRepair(session, device) {
    let candidate = null;

    const onPress = (source, scene) => {
      const own = source === device;
      const known = this.getTargets(source).includes(device);
      if (!own && !known) candidate = source;
      session.emit('press', {
        button: scene.button.button,
        group: scene.button.group,
        from: own ? 'own' : known ? 'replacement' : 'other',
        name: source.getName(),
      }).catch(() => {});
    };
    const onBattery = (source, level) => {
      if (source !== device) return;
      session.emit('battery', level).catch(() => {});
    };
    this.presses.on('press', onPress);
    this.presses.on('battery', onBattery);
    session.setHandler('disconnect', async () => {
      this.presses.off('press', onPress);
      this.presses.off('battery', onBattery);
    });

    const status = () => {
      const replacement = this.getReplacement(device);
      return { name: device.getName(), replacement: replacement && replacement.getName() };
    };
    session.setHandler('status', async () => status());
    session.setHandler('replace', async () => {
      if (!candidate) throw new Error('No other switch has been pressed');
      await this.setReplacement(device, candidate);
      candidate = null;
      return status();
    });
    session.setHandler('undo', async () => {
      await this.setReplacement(device, null);
      return status();
    });
  }

};
