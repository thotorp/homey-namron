'use strict';

module.exports = {
  async getSwitches({ homey }) {
    return homey.app.getSwitches();
  },
  async askForBatteries({ homey }) {
    return homey.app.askForBatteries();
  },
  async replaceSwitch({ homey, body }) {
    return homey.app.replace(body);
  },
};
