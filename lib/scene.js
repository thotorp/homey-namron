'use strict';

// Which button each Central Scene number is, per model, and which flow cards it starts.

const MODES = {
  0: 'pressed',
  1: 'released',
  2: 'held_down',
  'Key Pressed 1 time': 'pressed',
  'Key Released': 'released',
  'Key Held Down': 'held_down',
};

const UP = 1;
const DOWN = -1;
const ALTERNATE = 0;

// One on and one off button per group
function groups(count) {
  const buttons = [];
  for (let group = 1; group <= count; group++) {
    for (const [button, dim] of [['on', UP], ['off', DOWN]]) {
      buttons.push({
        button, dim, group: String(group), card: `sr_${button}_button_mode_g${count}`, dimCard: `dim_step_g${count}`,
      });
    }
  }
  return buttons;
}

const single = (button, card, extra) => ({ button, card, ...extra });

// Buttons in scene order, the first is scene 1
const MODELS = {
  4512711: [
    single('all_on', 'sr_all_on_button_mode'),
    single('all_off', 'sr_all_off_button_mode'),
    ...groups(4),
    single('s1', 'sr_scene_button_mode_s2', { args: { scene: 's1' } }),
    single('s2', 'sr_scene_button_mode_s2', { args: { scene: 's2' } }),
  ],
  4512712: [
    single('switch', 'sr_switch_button_mode'),
    single('brightness', 'sr_brightness_button_mode', { dim: ALTERNATE, dimCard: 'dim_step' }),
  ],
  4512713: [
    single('on', 'sr_on_button_mode'),
    single('off', 'sr_off_button_mode'),
    single('up', 'sr_brightness_type_button_mode', { args: { type: 'up' }, dim: UP, dimCard: 'dim_step' }),
    single('down', 'sr_brightness_type_button_mode', { args: { type: 'down' }, dim: DOWN, dimCard: 'dim_step' }),
  ],
  4512714: groups(4),
  4512720: groups(2),
  4512774: groups(4),
};

const OLD_SUFFIX = { pressed: '', held_down: '_key_held_down', released: '_key_released' };

function parseScene(model, report) {
  const button = MODELS[model][Number(report && report['Scene Number']) - 1];
  const mode = MODES[report && report.Properties1 && report.Properties1['Key Attributes']];
  if (!button || !mode) return null;
  const cards = [button.card];
  // Older flows still use the deprecated cards of this model
  if (model === '4512714') cards.push(`4512714_${button.button}${OLD_SUFFIX[mode]}`);
  const state = { mode, ...button.args };
  if (button.group) state.group = button.group;
  return { button, mode, cards, state };
}

const buttonId = ({ group, button }) => `${group || 0}:${button}`;

// A flow runs when everything chosen on its card fits the button
function matches(args, state) {
  if (args.button && args.button.id !== state.button) return false;
  return ['group', 'mode', 'type', 'scene', 'times'].every(name => args[name] === undefined || args[name] === state[name]);
}

module.exports = { MODELS, parseScene, matches, buttonId };
