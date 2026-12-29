'use strict';

const WINDOW = 700;

// Counts quick presses on the same button. The count is sent when no more presses follow,
// so three presses are not also reported as two.
module.exports = class PressCounter {

  constructor(homey, send) {
    this.homey = homey;
    this.send = send;
    this.count = 0;
  }

  handle({ button, mode }) {
    if (mode === 'released') return;
    if (mode === 'held_down' || button !== this.button) this.finish();
    if (mode !== 'pressed') return;
    this.button = button;
    this.count++;
    this.homey.clearTimeout(this.timer);
    this.timer = this.homey.setTimeout(() => this.finish(), WINDOW);
  }

  finish() {
    const { button, count } = this;
    this.stop();
    if (count > 1) this.send(button, count);
  }

  stop() {
    this.homey.clearTimeout(this.timer);
    this.button = null;
    this.count = 0;
  }

};
