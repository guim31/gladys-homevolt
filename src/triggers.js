// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`): the battery reached a charge
// level, or dropped below one.
//
// What they add to a plain "battery level" device trigger: the user picks the
// level in a list, the event fires once per crossing, and a hysteresis keeps a
// level hovering around the threshold from firing again and again (the core's
// filters only do equality, so each crossed level is its own event and the
// scene matches the level it was set on). Nothing fires on the first reading
// after a (re)start: a battery already low is not "becoming" low.
// -----------------------------------------------------------------------------

export const TRIGGERS = {
  FULL: 'battery_full',
  LOW: 'battery_low',
};

/** Levels offered in the scene editor, in percent (strings: select values). */
export const FULL_LEVELS = ['80', '90', '95', '100'];
export const LOW_LEVELS = ['5', '10', '15', '20', '25', '30', '40', '50'];

/** Points the level must move back before the same threshold fires again. */
export const HYSTERESIS = 3;
/** "100 %" is reached from 99.5 % (the system rounds, and rarely shows 100.0). */
const FULL_TOLERANCE = 0.5;

const reached = (soc, level) => soc >= (level === 100 ? level - FULL_TOLERANCE : level);

/**
 * Tracks the crossings of one system.
 * @returns {{ update(soc: number): Array<{ key: string, level: string }> }}
 */
export function createLevelTracker() {
  // Per level: true when the next crossing may fire.
  const armedFull = new Map();
  const armedLow = new Map();
  let started = false;

  return {
    update(soc) {
      if (typeof soc !== 'number' || !Number.isFinite(soc)) {
        return [];
      }
      const events = [];
      for (const text of FULL_LEVELS) {
        const level = Number(text);
        if (!started) {
          armedFull.set(text, !reached(soc, level));
        } else if (armedFull.get(text) && reached(soc, level)) {
          armedFull.set(text, false);
          events.push({ key: TRIGGERS.FULL, level: text });
        } else if (!armedFull.get(text) && soc <= level - HYSTERESIS) {
          armedFull.set(text, true);
        }
      }
      for (const text of LOW_LEVELS) {
        const level = Number(text);
        if (!started) {
          armedLow.set(text, soc >= level);
        } else if (armedLow.get(text) && soc < level) {
          armedLow.set(text, false);
          events.push({ key: TRIGGERS.LOW, level: text });
        } else if (!armedLow.get(text) && soc >= level + HYSTERESIS) {
          armedLow.set(text, true);
        }
      }
      started = true;
      return events;
    },
  };
}
