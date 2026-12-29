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

  buttonName({ group, button }) {
    const name = this.homey.__(`repair.${button}`);
    return group ? `${this.homey.__('repair.group', { group })} ${name}` : name;
  }

};
