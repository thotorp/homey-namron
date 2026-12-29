'use strict';

const Homey = require('homey');
const { MODELS, matches, buttonId } = require('./lib/scene');

module.exports = class NamronApp extends Homey.App {

  async onInit() {
    this.cards = {};
    for (const { id } of this.homey.manifest.flow.triggers) {
      this.cards[id] = this.homey.flow.getDeviceTriggerCard(id);
      this.cards[id].registerRunListener(async (args, state) => matches(args, state));
    }
    this.cards.button_multi.registerArgumentAutocompleteListener('button', async (query, { device }) => MODELS[device.driver.id]
      .map(button => ({ id: buttonId(button), name: this.buttonName(button) }))
      .filter(({ name }) => name.toLowerCase().includes(query.toLowerCase())));
  }

  getSwitches() {
    return Object.values(this.homey.drivers.getDrivers()).flatMap(driver => driver.getSwitches());
  }

  askForBatteries() {
    for (const driver of Object.values(this.homey.drivers.getDrivers())) {
      for (const device of driver.getDevices()) device.askForBattery();
    }
    return this.getSwitches();
  }

  // Lets the switch with id "by" run the flows of the one with id "id". Without "by" the link is removed.
  async replace({ id, by }) {
    for (const driver of Object.values(this.homey.drivers.getDrivers())) {
      const device = driver.findSwitch(id);
      if (!device) continue;
      const replacement = by ? driver.findSwitch(by) : null;
      if (by && !replacement) throw new Error('The switches must be the same model');
      await driver.setReplacement(device, replacement);
      return this.getSwitches();
    }
    throw new Error('Switch not found');
  }

  buttonName({ group, button }) {
    const name = this.homey.__(`button.${button}`);
    return group ? `${this.homey.__('button.group', { group })} ${name}` : name;
  }

};
