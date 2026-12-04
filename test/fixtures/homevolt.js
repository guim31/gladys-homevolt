// -----------------------------------------------------------------------------
// /ems.json answers, in the shape of the Homevolt local API (Tibber's
// homevolt-local-api-doc, firmware esp 3056 / EMS v31.4) and of the Home
// Assistant integration's fixtures. Identifiers and serial numbers are
// invented; the measurements are those of the documented sample.
//
// - stackWithClamps(): two stacked units (2 x 6.6 kWh blades each), grid and
//   solar current clamps and the virtual "load" sensor of the house;
// - singleUnit(): one unit, no clamp, no aggregated block (older answers).
// -----------------------------------------------------------------------------

export const STACK_ID = '02a1b2c3d4e5';
export const SINGLE_ID = '02f0e0d0c0b0';

function unit(ecuId, overrides = {}) {
  return {
    ecu_id: ecuId,
    ecu_host: '',
    ecu_version: '',
    error: 0,
    error_str: 'No error',
    op_state: 1,
    op_state_str: 'idle',
    ems_info: {
      protocol_version: 5,
      fw_version: 'v31.4',
      rated_capacity: 13304,
      rated_power: 6000,
      rated_pv_power: 0,
      model: 'B6',
    },
    bms_info: [
      { fw_version: 'v6', serial_number: '80000000000000000001', rated_cap: 6652, id: 0 },
      { fw_version: 'v6', serial_number: '80000000000000000002', rated_cap: 6652, id: 1 },
    ],
    ems_data: {
      timestamp_ms: 1766130780000,
      state: 4,
      state_str: 'Throttled',
      warning: 0,
      warning_str: [],
      alarm: 0,
      alarm_str: [],
      frequency: 49998,
      power: -7,
      energy_produced: 3602110,
      energy_consumed: 4050829,
      sys_temp: 205,
      avail_cap: 10817,
      soc_avg: 6812,
    },
    bms_data: [
      {
        energy_avail: 3800,
        cycle_count: 272,
        soc: 7000,
        state: 5,
        alarm: 0,
        alarm_str: [],
        tmin: 212,
        tmax: 229,
      },
      {
        energy_avail: 3600,
        cycle_count: 271,
        soc: 6700,
        state: 5,
        alarm: 0,
        alarm_str: [],
        tmin: 214,
        tmax: 237,
      },
    ],
    ems_prediction: {
      avail_ch_pwr: 6028,
      avail_di_pwr: 6028,
      avail_ch_energy: 4243,
      avail_di_energy: 9061,
    },
    ems_voltage: { l1: 2305, l2: 2315, l3: 2331, l1_l2: 3997, l2_l3: 4009, l3_l1: 4032 },
    ems_current: { l1: 0, l2: 0, l3: 0 },
    ems_aggregate: { imported_kwh: 916.37, exported_kwh: 4197.55 },
    error_cnt: 0,
    ...overrides,
  };
}

const phase = (voltage, amp, power) => ({ voltage, amp, power, pf: 0.9 });

export function stackWithClamps() {
  const second = unit('02a1b2c3d4e6');
  second.ems_data = {
    ...second.ems_data,
    power: -3,
    energy_produced: 1634915,
    energy_consumed: 2126913,
    sys_temp: 214,
    soc_avg: 6588,
  };
  return {
    $type: 'ems_data',
    ts: 1766130780,
    ems: [unit(STACK_ID), second],
    aggregated: {
      error: 0,
      error_str: 'No error',
      op_state: 1,
      op_state_str: 'idle',
      ems_data: {
        timestamp_ms: 1766130780000,
        state: 4,
        state_str: 'Throttled',
        alarm: 0,
        alarm_str: [],
        frequency: 49997,
        power: -10,
        energy_produced: 5237025,
        energy_consumed: 6177742,
        sys_temp: 204,
        avail_cap: 23033,
        soc_avg: 6700,
      },
      ems_prediction: {
        avail_ch_pwr: 12056,
        avail_di_pwr: 12056,
        avail_ch_energy: 8780,
        avail_di_energy: 17828,
      },
    },
    sensors: [
      {
        function: 'battery',
        sensor_type: 'ems',
        euid: '0000' + STACK_ID,
        available: true,
        phase: [phase(230.5, 0, 0), phase(231.5, 0, 0), phase(233.1, 0, 0)],
        total_power: -7,
        energy_imported: 916.37,
        energy_exported: 4197.55,
      },
      {
        function: 'solar',
        sensor_type: 'pulse_ct',
        node_id: 3,
        euid: '0011223344556677',
        available: true,
        rssi: -87,
        average_rssi: -86.65,
        phase: [phase(230.4, 0.12, 6.63), phase(231.1, 0, 0), phase(233, 0, 0)],
        total_power: 6,
        energy_imported: 13292.32,
        energy_exported: 12.85,
      },
      {
        function: 'grid',
        sensor_type: 'pulse_ct',
        node_id: 1,
        euid: '8899aabbccddeeff',
        available: true,
        rssi: -81,
        average_rssi: -81.46,
        phase: [phase(230.4, 10.16, 2235.02), phase(231.2, 2.13, 164.78), phase(233, 4.73, 882.42)],
        total_power: 3282,
        energy_imported: 8337.99,
        energy_exported: 7485,
      },
      {
        function: 'load',
        sensor_type: 'virtual',
        euid: '0000000000000000',
        available: true,
        phase: [
          phase(230.4, 10.28, -2369.15),
          phase(231.2, 2.13, -491.87),
          phase(233, 4.73, -1101.56),
        ],
        total_power: -3278,
        energy_imported: 489.16,
        energy_exported: 14019.34,
      },
    ],
  };
}

export function singleUnit() {
  return { $type: 'ems_data', ts: 1766130780, ems: [unit(SINGLE_ID)], sensors: [] };
}

/** Set the level (percent) and power (W, > 0 discharging) of a system answer. */
export function withBattery(answer, { soc, power }) {
  const target = answer.aggregated ?? answer.ems[0];
  if (soc !== undefined) {
    target.ems_data.soc_avg = Math.round(soc * 100);
  }
  if (power !== undefined) {
    target.ems_data.power = power;
  }
  return answer;
}
