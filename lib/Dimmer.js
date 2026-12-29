'use strict';

const STEP = 0.1;
const INTERVAL = 500;
const MAX_STEPS = 11;
const SAME_HOLD = 10 * 1000;

// Sends small dim steps for as long as a button is held. The switch may repeat "held down",
// and "released" can get lost, so repeats are ignored and the steps stop by themselves.
module.exports = class Dimmer {

  constructor(homey, send) {
    this.homey = homey;
    this.send = send;
    this.lastDirection = -1;
  }

  handle({ button, mode }) {
    if (mode !== 'held_down') {
      this.stop();
      this.held = null;
      return;
    }
    const now = Date.now();
    if (this.held === button && now - this.heldAt < SAME_HOLD) return;
    this.stop();
    this.held = button;
    this.heldAt = now;
    if (!button.dimCard) return;

    // A single brightness button changes direction every time it is held
    const direction = button.dim || -this.lastDirection;
    this.lastDirection = direction;
    let left = MAX_STEPS;
    const step = () => {
      this.send(button, direction * STEP);
      if (--left === 0) this.stop();
    };
    this.timer = this.homey.setInterval(step, INTERVAL);
    step();
  }

  stop() {
    if (this.timer) this.homey.clearInterval(this.timer);
    this.timer = null;
  }

};
