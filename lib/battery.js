'use strict';

const HOUR = 60 * 60 * 1000;
const READ_EVERY = 12 * HOUR;
const RETRY_AFTER = HOUR / 6;
const GIVE_UP_AFTER = 6 * HOUR;

// Returns 0-100, or null when the report holds no usable level. 255 is the Z-Wave low battery warning.
function parseBattery(report) {
  if (!report) return null;
  if (report['Battery Level'] === 'battery low warning') return 1;
  const raw = report['Battery Level (Raw)'];
  const level = raw === undefined || raw === null ? NaN : Number(typeof raw === 'object' ? raw[0] : raw);
  if (level === 255) return 1;
  return level >= 0 && level <= 100 ? level : null;
}

// The switch never wakes up on its own, so the level can only be read right after a press.
// A request may stay queued while the switch sleeps, so only one is outstanding at a time.
function shouldRead(now, { readAt = 0, triedAt = 0, pending = false }) {
  if (now - readAt < READ_EVERY) return false;
  return now - triedAt >= (pending ? GIVE_UP_AFTER : RETRY_AFTER);
}

module.exports = { parseBattery, shouldRead };
