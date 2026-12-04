// -----------------------------------------------------------------------------
// /ems.json -> a plain snapshot of the system, in Gladys units.
//
// The answer lists every EMS unit (`ems[]`: one per stacked Homevolt, the
// first being the one asked), an `aggregated` block summing them, and the
// `sensors[]`: the EMS themselves, the wireless current clamps of the grid
// and of the solar production, and a virtual "load" sensor (the house).
//
// Units on the wire (local API doc + fixtures of the Home Assistant
// integration): state of charge in hundredths of a percent, temperatures in
// tenths of a degree, ems_data energies in Wh, sensor energies in kWh.
// Signs: battery power > 0 when discharging, < 0 when charging; grid power
// > 0 when importing; the virtual load sensor is negative when the house
// consumes.
// -----------------------------------------------------------------------------

/** Below this power (W) the battery is said idle: the inverter idles at a few W. */
export const IDLE_THRESHOLD_W = 30;

export const STATUS = {
  CHARGING: 'charging',
  DISCHARGING: 'discharging',
  IDLE: 'idle',
  ALARM: 'alarm',
};

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const round = (value, digits = 0) => {
  if (value === null) {
    return null;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const scaled = (value, divisor, digits) => {
  const n = num(value);
  return n === null ? null : round(n / divisor, digits);
};
const sum = (values) => {
  const known = values.filter((value) => value !== null);
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
};

function sensorPower(sensor) {
  const total = num(sensor.total_power);
  if (total !== null) {
    return total;
  }
  return sum((sensor.phase ?? []).map((phase) => num(phase?.power)));
}

/** The CT sensors of one function (grid, solar...), summed. */
function sensorsOf(sensors, fn) {
  const found = sensors.filter(
    (sensor) =>
      sensor?.function === fn && sensor.available !== false && sensor.sensor_type !== 'ems',
  );
  if (found.length === 0) {
    return null;
  }
  return {
    powerW: round(sum(found.map(sensorPower))),
    importedKwh: round(sum(found.map((sensor) => num(sensor.energy_imported))), 2),
    exportedKwh: round(sum(found.map((sensor) => num(sensor.energy_exported))), 2),
  };
}

/** Alarms and errors of the system, as the firmware words them. */
function alarmsOf(units, aggregated) {
  const alarms = new Set();
  for (const block of [aggregated, ...units]) {
    if (!block) {
      continue;
    }
    if (num(block.error) && block.error_str) {
      alarms.add(String(block.error_str));
    }
    for (const text of block.ems_data?.alarm_str ?? []) {
      alarms.add(String(text));
    }
    for (const bms of block.bms_data ?? []) {
      for (const text of bms?.alarm_str ?? []) {
        alarms.add(String(text));
      }
    }
  }
  return [...alarms];
}

/**
 * @param {unknown} json the /ems.json answer
 * @returns {object | null} the snapshot, null when the answer has no EMS
 */
export function parseEms(json) {
  const units = Array.isArray(json?.ems) ? json.ems.filter((unit) => unit && unit.ecu_id) : [];
  if (units.length === 0) {
    return null;
  }
  const first = units[0];
  // A single unit may come without the aggregated block: it is then the system.
  const aggregated = json.aggregated?.ems_data ? json.aggregated : null;
  const data = (aggregated ?? first).ems_data ?? {};
  const prediction = (aggregated ?? first).ems_prediction ?? {};
  const sensors = Array.isArray(json.sensors) ? json.sensors : [];

  const powerW = round(num(data.power));
  const alarms = alarmsOf(units, aggregated);
  let status = null;
  if (alarms.length > 0) {
    status = STATUS.ALARM;
  } else if (powerW !== null) {
    if (Math.abs(powerW) < IDLE_THRESHOLD_W) {
      status = STATUS.IDLE;
    } else {
      status = powerW < 0 ? STATUS.CHARGING : STATUS.DISCHARGING;
    }
  }

  const load = sensorsOf(sensors, 'load');
  const tempsC = units.map((unit) => num(unit.ems_data?.sys_temp));
  const knownTemps = tempsC.filter((t) => t !== null);
  return {
    id: String(first.ecu_id).toLowerCase(),
    units: units.length,
    model: first.ems_info?.model ? String(first.ems_info.model) : null,
    ratedPowerW: sum(units.map((unit) => num(unit.ems_info?.rated_power))),
    ratedCapacityWh: sum(
      units.map((unit) => num(unit.ems_info?.rated_capacity ?? unit.ems_info?.rated_cap)),
    ),
    socPercent: scaled(data.soc_avg, 100, 1),
    powerW,
    chargePowerW: powerW === null ? null : Math.max(0, -powerW),
    dischargePowerW: powerW === null ? null : Math.max(0, powerW),
    // ems_data energies are lifetime counters in Wh: consumed = charged,
    // produced = discharged (produced matches cycle_count x rated capacity).
    chargedKwh: scaled(data.energy_consumed, 1000, 2),
    dischargedKwh: scaled(data.energy_produced, 1000, 2),
    remainingKwh: scaled(prediction.avail_di_energy, 1000, 2),
    // The warmest unit: what matters for a stack.
    temperatureC: knownTemps.length > 0 ? round(Math.max(...knownTemps) / 10, 1) : null,
    status,
    alarms,
    grid: sensorsOf(sensors, 'grid'),
    solar: sensorsOf(sensors, 'solar'),
    housePowerW: load && load.powerW !== null ? Math.max(0, -load.powerW) : null,
  };
}
