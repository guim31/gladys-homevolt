// -----------------------------------------------------------------------------
// Conformity with the Gladys core, on every device discovered from realistic
// fixtures (a stack of two units with grid and solar clamps, a single unit
// without clamp), in every feature-name language and refresh interval.
//
// The table (test/fixtures/gladys-feature-table.json) is extracted from the
// core code: a category/type couple missing there shows as "undefined" or
// without icon in Gladys, a poll frequency outside its list is a 400 on
// discovery, a feature without min/max is a 422 on "Add to Gladys".
// Do not loosen this test to make it pass: fix the integration.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { POLL_INTERVALS } from '../src/config.js';
import { createWorld } from './helpers/world.js';
import { singleUnit, stackWithClamps } from './fixtures/homevolt.js';

const table = JSON.parse(
  await readFile(new URL('./fixtures/gladys-feature-table.json', import.meta.url), 'utf8'),
);

const systems = {
  stackWithClamps: { answer: stackWithClamps, features: 14 },
  singleUnit: { answer: singleUnit, features: 8 },
};

for (const [system, spec] of Object.entries(systems)) {
  for (const language of ['en', 'fr', 'de', 'es']) {
    for (const interval of POLL_INTERVALS) {
      test(`the discovered device follows the Gladys rules (${system}, ${language}, ${interval} s)`, async () => {
        const world = await createWorld({
          answer: spec.answer(),
          config: { language, poll_interval: interval },
          addDevices: true,
        });
        try {
          const devices = world.fake.discoveredDevices;
          assert.equal(devices.length, 1);
          const [device] = devices;
          const where = device.name;

          if (device.poll_frequency === undefined) {
            assert.notEqual(
              device.should_poll,
              true,
              `${where}: should_poll without poll_frequency`,
            );
          } else {
            assert.equal(device.should_poll, true, `${where}: poll_frequency without should_poll`);
            assert.ok(
              table.poll_frequencies_ms.includes(device.poll_frequency),
              `${where}: poll_frequency ${device.poll_frequency} not in ${table.poll_frequencies_ms}`,
            );
          }

          assert.equal(device.features.length, spec.features);
          const externalIds = new Set();
          const names = new Set();
          for (const feature of device.features) {
            const at = `${where} / ${feature.name}`;
            const pair = table.pairs[`${feature.category}/${feature.type}`];
            assert.ok(
              pair,
              `${at}: ${feature.category}/${feature.type} is not a couple Gladys knows`,
            );
            assert.ok(
              pair.label_en && pair.label_fr && pair.icon,
              `${at}: couple without label or icon`,
            );
            assert.equal(typeof feature.min, 'number', `${at}: min must be a number`);
            assert.equal(typeof feature.max, 'number', `${at}: max must be a number`);
            assert.ok(
              Number.isFinite(feature.min) && Number.isFinite(feature.max),
              `${at}: finite min/max`,
            );
            assert.ok(feature.min <= feature.max, `${at}: min > max`);
            assert.equal(typeof feature.read_only, 'boolean', `${at}: read_only must be a boolean`);
            assert.equal(
              typeof feature.has_feedback,
              'boolean',
              `${at}: has_feedback must be a boolean`,
            );
            assert.equal(feature.read_only, true, `${at}: the integration only reads`);
            if (feature.unit !== undefined) {
              assert.ok(table.units.includes(feature.unit), `${at}: unknown unit ${feature.unit}`);
              const allowed = table.units_by_category[feature.category];
              if (allowed) {
                assert.ok(
                  allowed.includes(feature.unit),
                  `${at}: ${feature.unit} for ${feature.category}`,
                );
              }
            }
            assert.ok(!externalIds.has(feature.external_id), `${at}: duplicate external_id`);
            externalIds.add(feature.external_id);
            assert.ok(
              feature.external_id.startsWith(`${device.external_id}:`),
              `${at}: foreign id`,
            );
            assert.ok(!names.has(feature.name), `${at}: duplicate feature name on the device`);
            names.add(feature.name);
            assert.ok(feature.name.length <= 40, `${at}: name longer than 40 characters`);
            if (feature.min < 0 && feature.unit === 'watt') {
              assert.equal(feature.min, -feature.max, `${at}: asymmetric signed bounds`);
            }
          }

          // Every published state belongs to a feature, within its bounds; a text is never empty.
          const byId = new Map(device.features.map((feature) => [feature.external_id, feature]));
          assert.ok(world.fake.states.length >= spec.features - 1);
          for (const state of world.fake.states) {
            const target = byId.get(state.device_feature_external_id);
            assert.ok(target, `state for an unknown feature ${state.device_feature_external_id}`);
            if (target.category === 'text') {
              assert.ok(typeof state.text === 'string' && state.text.length > 0);
            } else {
              assert.ok(
                state.state >= target.min && state.state <= target.max,
                `${target.name}: ${state.state}`,
              );
            }
          }
        } finally {
          await world.stop();
        }
      });
    }
  }
}

test('energy: the battery counters are battery indexes, never a house consumption index', async () => {
  const world = await createWorld({ answer: stackWithClamps() });
  try {
    const features = world.fake.discoveredDevices[0].features;
    const consumption = features.filter(
      (feature) =>
        feature.category === 'energy-sensor' && ['index', 'energy'].includes(feature.type),
    );
    assert.deepEqual(consumption, []);
    const kinds = Object.fromEntries(
      features.map((feature) => [
        feature.external_id.split(':').pop(),
        `${feature.category}/${feature.type}`,
      ]),
    );
    assert.equal(kinds.charge_index, 'battery-storage/charge-index');
    assert.equal(kinds.discharge_index, 'battery-storage/discharge-index');
    assert.equal(kinds.grid_import_index, 'grid-sensor/input-index');
    assert.equal(kinds.solar_index, 'energy-production-sensor/index');
  } finally {
    await world.stop();
  }
});
