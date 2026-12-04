// -----------------------------------------------------------------------------
// The integration end to end, against the fake Homevolt and the SDK's fake
// Gladys: discovery, states, the container's own timer, the connection
// status, quiet logs, the scene triggers, the "Test the connection" action.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { startFakeHomevolt } from './helpers/fakeHomevolt.js';
import { createRecordingLogger, createWorld } from './helpers/world.js';
import { STACK_ID, singleUnit, stackWithClamps, withBattery } from './fixtures/homevolt.js';

const feature = (world, key) =>
  `${world.fake.discoveredDevices[0].external_id.replace(/:$/, '')}:${key}`;

test('discovery: one device per system, its states only once added to Gladys', async () => {
  const world = await createWorld({ answer: stackWithClamps() });
  try {
    const [device] = world.fake.discoveredDevices;
    assert.equal(device.external_id, `ext:test-integration:system:${STACK_ID}`);
    assert.equal(device.name, 'Homevolt B6');
    assert.equal(device.poll_frequency, 15000);
    assert.equal(world.fake.states.length, 0, 'nothing published for a device not added');

    await world.fake.deviceCreated({ ...device, id: 'id-1' });
    assert.equal(world.fake.lastState(feature(world, 'battery_level')), 67);
    assert.equal(world.fake.lastState(feature(world, 'grid_power')), 3282);
    assert.equal(world.fake.lastState(feature(world, 'house_power')), 3278);
    assert.equal(world.fake.lastState(feature(world, 'charge_index')), 6177.74);
    const status = world.fake.states.find(
      (state) => state.device_feature_external_id === feature(world, 'status'),
    );
    assert.equal(status.text, 'En veille');
    assert.ok(world.fake.widgetRefreshes.length > 0, 'the widgets re-pull once added');
  } finally {
    await world.stop();
  }
});

test('only the changes are published, and everything again when the device is updated', async () => {
  let clock = 0;
  const world = await createWorld({
    answer: stackWithClamps(),
    addDevices: true,
    now: () => clock,
  });
  try {
    const before = world.fake.states.length;
    clock += 15000;
    await world.app.cycle();
    assert.equal(world.fake.states.length, before, 'nothing changed, nothing sent');

    withBattery(world.homevolt.answer, { soc: 67.5, power: -2000 });
    clock += 15000;
    await world.app.cycle();
    const sent = world.fake.states.slice(before).map((s) => s.device_feature_external_id);
    assert.deepEqual(sent.map((id) => id.split(':').pop()).sort(), [
      'battery_level',
      'charge_power',
      'status',
    ]);

    const count = world.fake.states.length;
    await world.fake.deviceUpdated({ ...world.fake.discoveredDevices[0], id: 'id-1' });
    assert.equal(world.fake.states.length - count, 14, 'every feature sent again');
  } finally {
    await world.stop();
  }
});

test('the container reads the system on its own timer, without the core calling onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const homevolt = await startFakeHomevolt({ answer: singleUnit() });
  const gladys = createFakeGladys({ config: { host: homevolt.host, poll_interval: '10' } });
  const app = registerHandlers(gladys, { logger: createRecordingLogger() });
  try {
    await gladys.connect();
    const [device] = gladys.fake.discoveredDevices;
    await gladys.fake.deviceCreated({ ...device, id: 'id-1' });
    const id = `${device.external_id}:battery_level`;
    assert.equal(gladys.fake.lastState(id), 68.1);

    withBattery(homevolt.answer, { soc: 55 });
    t.mock.timers.tick(10000);
    for (let i = 0; i < 200 && gladys.fake.lastState(id) !== 55; i += 1) {
      await tick();
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal(gladys.fake.lastState(id), 55);
    assert.ok(!gladys.fake.requests.some((r) => r.path.includes('poll')));
  } finally {
    app.stop();
    await gladys.disconnect();
    await homevolt.close();
  }
});

test('onPoll is a fallback: skipped right after the timer read', async () => {
  let clock = 0;
  const world = await createWorld({ answer: singleUnit(), addDevices: true, now: () => clock });
  try {
    const reads = world.homevolt.requests.length;
    clock += 5000;
    await world.fake.poll(world.fake.discoveredDevices[0]);
    assert.equal(world.homevolt.requests.length, reads);
    clock += 10000;
    await world.fake.poll(world.fake.discoveredDevices[0]);
    assert.equal(world.homevolt.requests.length, reads + 1);
  } finally {
    await world.stop();
  }
});

test('quiet logs: a normal cycle writes nothing at info level', async () => {
  let clock = 0;
  const world = await createWorld({ answer: singleUnit(), addDevices: true, now: () => clock });
  try {
    world.logger.clear();
    for (let i = 0; i < 5; i += 1) {
      withBattery(world.homevolt.answer, { soc: 60 - i, power: 500 + i });
      clock += 15000;
      await world.app.cycle();
    }
    assert.deepEqual(
      world.logger.lines.filter((line) => line.level !== 'debug'),
      [],
    );
  } finally {
    await world.stop();
  }
});

test('an outage: one warning, one status, one line at the recovery, never the password', async () => {
  let clock = 0;
  const world = await createWorld({
    answer: singleUnit(),
    addDevices: true,
    now: () => clock,
    config: { password: 'pw-not-real' },
    serverPassword: 'pw-not-real',
  });
  try {
    world.logger.clear();
    world.homevolt.failure = 500;
    for (let i = 0; i < 4; i += 1) {
      clock += 15000;
      await world.app.cycle();
    }
    assert.equal(world.logger.at('warn').length, 1);
    const offline = world.fake.connectionStatuses.filter((s) => s.connected === false);
    assert.equal(offline.length, 1);
    assert.match(offline[0].message.fr, /API locale/);
    assert.deepEqual(Object.keys(offline[0].message).sort(), ['de', 'en', 'es', 'fr']);

    world.homevolt.failure = null;
    clock += 15000;
    await world.app.cycle();
    assert.deepEqual(
      world.logger.at('info').map((line) => line.text.replace(/:\d+$/, '')),
      ['Homevolt reachable again at http://127.0.0.1'],
    );
    assert.equal(world.fake.connectionStatuses.at(-1).connected, true);

    world.homevolt.password = 'changed-on-the-device';
    clock += 15000;
    await world.app.cycle();
    assert.match(world.fake.connectionStatuses.at(-1).message.en, /password/);
    assert.ok(!JSON.stringify(world.logger.lines).includes('pw-not-real'));
  } finally {
    await world.stop();
  }
});

test('no address: the configuration screen says so, nothing is read', async () => {
  const gladys = createFakeGladys({ config: {} });
  const app = registerHandlers(gladys, { timers: false, logger: createRecordingLogger() });
  try {
    await gladys.connect();
    assert.equal(gladys.fake.connectionStatus.connected, false);
    assert.match(gladys.fake.connectionStatus.message.fr, /adresse/);
    const ack = await gladys.fake.action('test_connection', {});
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /adresse/);
  } finally {
    app.stop();
    await gladys.disconnect();
  }
});

test('battery triggers: once per crossing, with hysteresis, never at startup', async () => {
  let clock = 0;
  const answer = withBattery(stackWithClamps(), { soc: 22 });
  const world = await createWorld({ answer, addDevices: true, now: () => clock });
  const step = async (soc) => {
    withBattery(world.homevolt.answer, { soc });
    clock += 15000;
    await world.app.cycle();
  };
  const events = () =>
    world.fake.sceneEvents.map((event) => `${event.key ?? event.type}:${event.data.level}`);
  try {
    assert.deepEqual(world.fake.sceneEvents, []);
    await step(19.5);
    assert.deepEqual(events(), ['battery_low:20']);
    const [event] = world.fake.sceneEvents;
    assert.equal(event.data.device, world.fake.discoveredDevices[0].external_id);
    assert.equal(event.data.device_name, 'Homevolt B6');
    assert.equal(event.data.battery_level, 19.5);

    await step(21);
    await step(19);
    assert.equal(world.fake.sceneEvents.length, 1, 'hovering around 20 % fires once');
    await step(23);
    await step(14);
    assert.deepEqual(events(), ['battery_low:20', 'battery_low:15', 'battery_low:20']);

    await step(79);
    await step(81);
    await step(99.6);
    assert.deepEqual(events().slice(3), [
      'battery_full:80',
      'battery_full:90',
      'battery_full:95',
      'battery_full:100',
    ]);
  } finally {
    await world.stop();
  }
});

test('Test the connection: green on success, red with the cause on failure', async () => {
  const world = await createWorld({ answer: stackWithClamps() });
  try {
    const ok = await world.fake.action('test_connection', {});
    assert.equal(ok.success, true);
    assert.match(ok.data.message.fr, /2 unité\(s\), batterie à 67 %.*réseau, solaire/);
    world.homevolt.failure = 'html';
    const failed = await world.fake.action('test_connection', {});
    assert.equal(failed.success, false);
    assert.match(failed.error.fr, /sans données de batterie/);
    assert.deepEqual(Object.keys(failed.error).sort(), ['de', 'en', 'es', 'fr']);
  } finally {
    await world.stop();
  }
});

test('a refused password stops the timer reads until the configuration is saved again', async () => {
  let clock = 0;
  const world = await createWorld({
    answer: singleUnit(),
    addDevices: true,
    now: () => clock,
    config: { password: 'old' },
    serverPassword: 'old',
  });
  try {
    world.homevolt.password = 'new';
    clock += 15000;
    await world.app.cycle();
    const reads = world.homevolt.requests.length;
    for (let i = 0; i < 5; i += 1) {
      clock += 15000;
      await world.app.cycle();
      await world.fake.poll(world.fake.discoveredDevices[0]);
    }
    assert.equal(world.homevolt.requests.length, reads, 'no read while the password is wrong');
    assert.match(world.fake.connectionStatus.message.fr, /mot de passe/);

    await world.fake.configUpdated({ host: world.homevolt.host, password: 'new' });
    assert.equal(world.homevolt.requests.length, reads + 1);
    assert.equal(world.fake.connectionStatus.connected, true);
  } finally {
    await world.stop();
  }
});

test('a clamp missing from one answer keeps its features (no structure change)', async () => {
  let clock = 0;
  const world = await createWorld({
    answer: stackWithClamps(),
    addDevices: true,
    now: () => clock,
  });
  try {
    const published = world.fake.requests.filter((r) => r.path === '/discovered_device').length;
    for (const sensor of world.homevolt.answer.sensors) {
      sensor.available = false;
    }
    clock += 15000;
    await world.app.cycle();
    assert.equal(
      world.fake.requests.filter((r) => r.path === '/discovered_device').length,
      published,
    );
    assert.equal(world.fake.discoveredDevices[0].features.length, 14);
  } finally {
    await world.stop();
  }
});

test('a read started before a new configuration is thrown away', async () => {
  const world = await createWorld({ answer: singleUnit(), addDevices: true });
  try {
    const other = await startFakeHomevolt({ answer: stackWithClamps() });
    try {
      world.homevolt.failure = 'hang';
      const stale = world.app.cycle({ force: true });
      await world.fake.configUpdated({ host: other.host });
      await stale;
      assert.equal(world.app.snapshot.id, STACK_ID);
      assert.equal(world.fake.connectionStatus.connected, true);
    } finally {
      await other.close();
    }
  } finally {
    await world.stop();
  }
});
