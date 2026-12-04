// -----------------------------------------------------------------------------
// /ems.json -> snapshot: units and signs of the local API.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEms, STATUS } from '../src/homevolt/parse.js';
import { STACK_ID, singleUnit, stackWithClamps, withBattery } from './fixtures/homevolt.js';

test('a stack with clamps: the aggregated block, and the grid, solar and house readings', () => {
  const s = parseEms(stackWithClamps());
  assert.equal(s.id, STACK_ID);
  assert.equal(s.units, 2);
  assert.equal(s.model, 'B6');
  assert.equal(s.ratedPowerW, 12000);
  assert.equal(s.ratedCapacityWh, 26608);
  assert.equal(s.socPercent, 67); // hundredths of a percent
  assert.equal(s.chargedKwh, 6177.74); // energy_consumed, Wh
  assert.equal(s.dischargedKwh, 5237.02); // energy_produced, Wh (5237025)
  assert.equal(s.remainingKwh, 17.83);
  assert.equal(s.temperatureC, 21.4); // the warmest unit, tenths of a degree
  assert.deepEqual(s.grid, { powerW: 3282, importedKwh: 8337.99, exportedKwh: 7485 });
  assert.equal(s.solar.powerW, 6);
  assert.equal(s.solar.importedKwh, 13292.32);
  assert.equal(s.housePowerW, 3278); // the load sensor is negative when the house consumes
  assert.equal(s.status, STATUS.IDLE); // -10 W
});

test('a single unit without aggregated block nor clamps', () => {
  const s = parseEms(singleUnit());
  assert.equal(s.units, 1);
  assert.equal(s.socPercent, 68.1);
  assert.equal(s.temperatureC, 20.5);
  assert.equal(s.grid, null);
  assert.equal(s.solar, null);
  assert.equal(s.housePowerW, null);
});

test('battery power: negative charges, positive discharges', () => {
  const charging = parseEms(withBattery(singleUnit(), { power: -2500 }));
  assert.equal(charging.status, STATUS.CHARGING);
  assert.equal(charging.chargePowerW, 2500);
  assert.equal(charging.dischargePowerW, 0);
  const discharging = parseEms(withBattery(singleUnit(), { power: 1800 }));
  assert.equal(discharging.status, STATUS.DISCHARGING);
  assert.equal(discharging.chargePowerW, 0);
  assert.equal(discharging.dischargePowerW, 1800);
});

test('an alarm of a unit or a battery blade makes the status an alarm, worded by the firmware', () => {
  const answer = singleUnit();
  answer.ems[0].bms_data[1].alarm_str = ['BMS_ALARM_OVER_TEMPERATURE'];
  const s = parseEms(answer);
  assert.equal(s.status, STATUS.ALARM);
  assert.deepEqual(s.alarms, ['BMS_ALARM_OVER_TEMPERATURE']);
});

test('a clamp marked unavailable is ignored, and an answer without EMS is refused', () => {
  const answer = stackWithClamps();
  answer.sensors.find((sensor) => sensor.function === 'solar').available = false;
  assert.equal(parseEms(answer).solar, null);
  assert.equal(parseEms({ ems: [] }), null);
  assert.equal(parseEms('<html>'), null);
  assert.equal(parseEms(null), null);
});

test('missing values stay unknown instead of becoming zero', () => {
  const answer = singleUnit();
  delete answer.ems[0].ems_data.soc_avg;
  delete answer.ems[0].ems_data.power;
  const s = parseEms(answer);
  assert.equal(s.socPercent, null);
  assert.equal(s.chargePowerW, null);
  assert.equal(s.status, null);
});
