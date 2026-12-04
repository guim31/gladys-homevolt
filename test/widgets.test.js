// -----------------------------------------------------------------------------
// The dashboard widget: valid for the core's vocabulary and budget, bound to
// features that exist on the device, every optional block can be hidden.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createWorld } from './helpers/world.js';
import { singleUnit, stackWithClamps, withBattery } from './fixtures/homevolt.js';

const get = async (world, settings = {}, language = 'fr') => {
  const ack = await world.fake.widgetGet('battery', { settings, language });
  assert.equal(ack.success, true);
  return ack.data.content;
};

const boundIds = (content) =>
  content.components.filter((c) => c.device_feature).map((c) => c.device_feature);

for (const [name, answer] of Object.entries({ stackWithClamps, singleUnit })) {
  for (const language of ['en', 'fr', 'de', 'es']) {
    test(`the widget is valid and bound to real features (${name}, ${language})`, async () => {
      const world = await createWorld({ answer: answer(), addDevices: true });
      try {
        const content = await get(world, {}, language);
        assert.deepEqual(validateWidgetContent(content), []);
        const ids = new Set(world.fake.discoveredDevices[0].features.map((f) => f.external_id));
        for (const id of boundIds(content)) {
          assert.ok(ids.has(id), `${id} is not a feature of the device`);
        }
        assert.equal(content.components[0].text, 'Homevolt B6');
      } finally {
        await world.stop();
      }
    });
  }
}

test('the widget shows the name given in Gladys, and the battery activity', async () => {
  const world = await createWorld({
    answer: withBattery(stackWithClamps(), { power: -2400 }),
    addDevices: true,
  });
  try {
    const device = world.fake.discoveredDevices[0];
    await world.fake.deviceUpdated({ ...device, id: 'id-1', name: 'Batterie garage' });
    const content = await get(world);
    assert.equal(content.components[0].text, 'Batterie garage');
    const status = content.components.find((c) => c.type === 'status');
    assert.equal(status.items[0].value, 'En charge · 2,4 kW');
    assert.equal(boundIds(content).length, 5);
  } finally {
    await world.stop();
  }
});

test('the site tiles and the status list can be hidden', async () => {
  const world = await createWorld({ answer: stackWithClamps(), addDevices: true });
  try {
    const content = await get(world, { show_site: false, show_status: false });
    assert.deepEqual(validateWidgetContent(content), []);
    assert.deepEqual(
      content.components.map((c) => c.type),
      ['text', 'gauge', 'value'],
    );
  } finally {
    await world.stop();
  }
});

test('before the device is added, the widget says what to do', async () => {
  const world = await createWorld({ answer: singleUnit() });
  try {
    const content = await get(world, {}, 'en');
    assert.deepEqual(validateWidgetContent(content), []);
    assert.match(content.components[0].text, /Discovery tab/);
  } finally {
    await world.stop();
  }
});

test('an unreachable system shows in the status list', async () => {
  let clock = 0;
  const world = await createWorld({ answer: singleUnit(), addDevices: true, now: () => clock });
  try {
    world.homevolt.failure = 500;
    clock += 15000;
    await world.app.cycle();
    const status = (await get(world, {}, 'en')).components.find((c) => c.type === 'status');
    assert.deepEqual(status.items.at(-1), {
      label: 'Connection',
      value: 'Not answering',
      color: 'danger',
    });
  } finally {
    await world.stop();
  }
});

test('clamps installed after the device was added stay out of the widget until updated', async () => {
  const world = await createWorld({ answer: singleUnit() });
  try {
    await world.fake.deviceCreated({ ...world.fake.discoveredDevices[0], id: 'id-1' });
    const clamped = stackWithClamps();
    clamped.ems[0].ecu_id = singleUnit().ems[0].ecu_id;
    world.homevolt.answer = clamped;
    await world.app.cycle({ force: true });
    const content = await get(world);
    const ids = new Set(world.fake.devices[0].features.map((f) => f.external_id));
    for (const id of boundIds(content)) {
      assert.ok(ids.has(id), `${id} is not on the added device`);
    }
    assert.equal(boundIds(content).length, 2);
  } finally {
    await world.stop();
  }
});
