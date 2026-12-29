'use strict';

const Homey = require('homey');
const { parseScene, buttonId } = require('./scene');
const { parseBattery, shouldRead } = require('./battery');
const Dimmer = require('./Dimmer');
const PressCounter = require('./PressCounter');
const { keyOf } = require('./SwitchDriver');

module.exports = class SwitchDevice extends Homey.Device {

  async onInit() {
    this.battery = { readAt: this.getStoreValue('batteryReadAt') || 0, triedAt: 0, pending: false, asked: false };
    this.dimmer = new Dimmer(this.homey, (button, step) => {
      this.trigger(button.dimCard, { step }, { group: button.group });
    });
    this.presses = new PressCounter(this.homey, (button, count) => {
      this.trigger('button_multi', {}, { button: buttonId(button), times: String(Math.min(count, 3)) });
    });

    try {
      this.node = await this.homey.zwave.getNode(this);
    } catch (err) {
      // The switch has left the network. Its flows must keep working through a replacement,
      // so the device stays as it is.
      this.error('No Z-Wave node:', err.message);
      return;
    }

    const { COMMAND_CLASS_CENTRAL_SCENE: scene, COMMAND_CLASS_BATTERY: battery } = this.node.CommandClass;
    if (scene) {
      scene.on('report', (command, report) => {
        if (command.name === 'CENTRAL_SCENE_NOTIFICATION') this.onScene(report);
      });
    } else this.error('The switch has no Central Scene support, the pairing was not completed');
    if (battery) {
      battery.on('report', (command, report) => {
        if (command.name === 'BATTERY_REPORT') this.onBattery(report).catch(this.error);
      });
    }
    this.node.on('online', online => {
      if (online) this.readBattery();
    });
  }

  async onDeleted() {
    this.dimmer.stop();
    this.presses.stop();
  }

  // Starts flows for this switch, and for those it was put in place of
  trigger(card, tokens, state) {
    for (const device of this.driver.getTargets(this)) {
      this.homey.app.cards[card].trigger(device, tokens, state).catch(this.error);
    }
  }

  onScene(report) {
    // The same notification can arrive twice, with the same sequence number
    const sequence = report && report['Sequence Number'];
    if (sequence !== undefined && sequence === this.sequence) return;
    this.sequence = sequence;

    const scene = parseScene(this.driver.id, report);
    if (!scene) return;

    for (const card of scene.cards) this.trigger(card, {}, scene.state);
    this.trigger('button_any', {
      group: Number(scene.button.group || 0), button: scene.button.button, mode: scene.mode,
    }, {});
    this.dimmer.handle(scene);
    this.presses.handle(scene);
    this.homey.api.realtime('press', { id: keyOf(this), button: this.homey.app.buttonName(scene.button) });
    this.readBattery();
  }

  // The switch cannot be woken from here, so the request waits until the user wakes it
  askForBattery() {
    if (!this.node) return;
    this.battery.asked = true;
    this.readBattery();
  }

  readBattery() {
    const battery = this.node.CommandClass.COMMAND_CLASS_BATTERY;
    if (!battery || !shouldRead(Date.now(), this.battery)) return;
    const triedAt = Date.now();
    this.battery.triedAt = triedAt;
    this.battery.pending = true;
    battery.BATTERY_GET()
      .then(report => this.onBattery(report))
      .catch(err => {
        this.error('Battery level not read:', err.message);
        if (this.battery.asked) this.homey.api.realtime('batteryFailed', { id: keyOf(this) });
      })
      .finally(() => {
        // A late answer to an abandoned request must not release a newer one
        if (this.battery.triedAt === triedAt) this.battery.pending = false;
      });
  }

  async onBattery(report) {
    const level = parseBattery(report);
    if (level === null) return;
    const now = Date.now();
    this.battery.readAt = now;
    this.battery.asked = false;
    const time = new Intl.DateTimeFormat(this.homey.i18n.getLanguage(), {
      dateStyle: 'medium', timeStyle: 'short', timeZone: this.homey.clock.getTimezone(),
    }).format(now);

    for (const device of this.driver.getTargets(this)) {
      await device.setCapabilityValue('measure_battery', level);
      if (device.hasCapability('alarm_battery')) await device.setCapabilityValue('alarm_battery', level <= 10);
      // Homey keeps the old timestamp when the level is unchanged, so the time is shown separately
      const text = `${level} % · ${time}`;
      await device.setStoreValue('batteryRead', text);
      // Homey refuses all settings of a switch whose wake-up interval is 0, which older ones have
      await device.setSettings({ battery_read: text }).catch(device.error);
    }
    await this.setStoreValue('batteryReadAt', now);
    this.homey.api.realtime('battery', { id: keyOf(this), level });
  }

};
