// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTION_KEYS, registerHandlers } from '../src/app.js';
import { DEFAULT_CONFIG, POLL_INTERVALS } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';
import { FULL_LEVELS, LOW_LEVELS, TRIGGERS } from '../src/triggers.js';
import { WIDGET_KEY } from '../src/widgets.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// Every list of form fields the manifest can declare (same field grammar).
const allFields = [
  ...(manifest.config_schema ?? []),
  ...[...(manifest.actions ?? []), ...(manifest.scene_triggers ?? [])].flatMap(
    (item) => item.fields ?? [],
  ),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

// The handlers the integration actually registers on the SDK.
const registered = createFakeGladys();
registerHandlers(registered, { timers: false }).stop();
const handlerKeys = (prefix) =>
  Object.keys(registered.handlers)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const field = (key) => manifest.config_schema.find((entry) => entry.key === key);

function minGladysVersion() {
  const match = manifest.gladys_version.match(/>=\s*(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, 'gladys_version must declare a minimum version');
  return match.slice(1).map(Number);
}

function isAtLeast(version, required) {
  for (let i = 0; i < required.length; i += 1) {
    if (version[i] !== required[i]) {
      return version[i] > required[i];
    }
  }
  return true;
}

test('the identity of the integration', () => {
  assert.equal(manifest.name, 'Homevolt');
  assert.equal(manifest.type, 'device');
  assert.deepEqual(manifest.transports, ['local']);
  assert.deepEqual(manifest.categories, ['energy']);
  assert.equal(manifest.docker_image, `ghcr.io/guim31/gladys-homevolt:${manifest.version}`);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-homevolt/main/cover.png',
  );
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('widgets and scene triggers require Gladys >= 5.1.0, and nothing newer is used', () => {
  assert.ok(isAtLeast(minGladysVersion(), [5, 1, 0]), manifest.gladys_version);
  assert.ok(!JSON.stringify(manifest.widgets).includes('"fields"'));
  assert.equal(manifest.countries, undefined);
  assert.equal(manifest.keywords, undefined);
});

test('every action of the manifest has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.actions), Object.values(ACTION_KEYS));
  assert.deepEqual(handlerKeys('action:'), Object.values(ACTION_KEYS));
});

test('the widget has its handler, and vice versa; it has no button', () => {
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  assert.deepEqual(handlerKeys('widget:'), [WIDGET_KEY]);
  assert.deepEqual(handlerKeys('widgetAction:'), []);
});

test('the scene triggers are the ones the code fires, with its levels', () => {
  assert.deepEqual(keysOf(manifest.scene_triggers), Object.values(TRIGGERS));
  assert.equal(manifest.scene_actions, undefined);
  const levels = { [TRIGGERS.FULL]: FULL_LEVELS, [TRIGGERS.LOW]: LOW_LEVELS };
  for (const trigger of manifest.scene_triggers) {
    assert.deepEqual(keysOf(trigger.fields), ['device', 'level']);
    assert.equal(trigger.fields[0].source, 'devices');
    assert.deepEqual(
      trigger.fields[1].options.map((option) => option.value),
      levels[trigger.key],
    );
    assert.deepEqual(keysOf(trigger.variables), ['device_name', 'level', 'battery_level']);
  }
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  for (const entry of manifest.config_schema) {
    if (entry.default !== undefined) {
      assert.equal(DEFAULT_CONFIG[entry.key], entry.default, `DEFAULT_CONFIG.${entry.key}`);
    }
  }
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    assert.ok(field(key), `DEFAULT_CONFIG.${key} is not in the manifest`);
  }
});

test('the select options are the values the code knows', () => {
  const values = (key) => field(key).options.map((option) => option.value);
  assert.deepEqual(values('language'), LANGUAGES);
  assert.deepEqual(values('poll_interval'), POLL_INTERVALS);
});

test('the only secret is the password of the configuration, never in an action', () => {
  assert.deepEqual(
    allFields.filter((entry) => entry.type === 'secret').map((entry) => entry.key),
    ['password'],
  );
  assert.equal(field('password').default, undefined);
  for (const action of manifest.actions) {
    assert.deepEqual(action.fields ?? [], []);
  }
});

test('the catalog description holds 10 to 100 characters in every language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});

test('every placeholder is a multi-language object', () => {
  for (const entry of allFields.filter((candidate) => candidate.placeholder !== undefined)) {
    assert.equal(typeof entry.placeholder, 'object', entry.key);
    assert.ok(entry.placeholder.en, entry.key);
  }
});
