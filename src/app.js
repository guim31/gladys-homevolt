// -----------------------------------------------------------------------------
// Registers every SDK handler on a GladysIntegration (or the SDK's fake
// Gladys) and returns the pieces, so index.js stays a few lines and the tests
// drive the very same wiring.
//
// Refresh: the device is published with `should_poll: true` and the chosen
// interval (10 s to 1 min, all in the core's list), but the core cannot be
// trusted to call onPoll (Gladys 5.2.0 skips a device created without
// `should_poll`, GladysAssistant/Gladys#3198): the container reads the system
// on its own timer, and the core's onPoll is a fallback skipped when the timer
// has just read it. One read = one GET /ems.json.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { DEVICE_TYPE, buildDevice, buildStates, featureSpecs } from './devices.js';
import { createClient, ERROR_KINDS, HomevoltError } from './homevolt/client.js';
import { parseEms } from './homevolt/parse.js';
import { formatNumber, localize, pick } from './i18n.js';
import { ACTION_TEXT, ActionFailure, STATUS } from './messages.js';
import { createLevelTracker } from './triggers.js';
import { WIDGET_KEY, widgetContent } from './widgets.js';

const defaultLogger = createLogger({ name: 'homevolt' });

export const ACTION_KEYS = { TEST_CONNECTION: 'test_connection' };

/** A stable value is sent again this often, so Gladys never shows it as stale. */
export const HEARTBEAT_MS = 6 * 60 * 60 * 1000;

/**
 * @param {object} gladys GladysIntegration instance
 * @param {object} [options] test seams: fetch, timers, now, timeoutMs, logger
 */
export function registerHandlers(gladys, options = {}) {
  const logger = options.logger ?? defaultLogger;
  const now = options.now ?? (() => Date.now());
  const timers = options.timers ?? true;

  let config = normalizeConfig({});
  let client = null;
  let snapshot = null; // last good reading
  let publishedSignature = null; // the discovered device last published
  let failing = null; // kind of the current failure, null when reachable
  let statusSent = null; // last connection status sent: 'ok' or a kind
  let tracker = createLevelTracker();
  // Clamps ever seen since the configuration was applied: a clamp missing
  // from one answer keeps its features (no "Update" for a radio glitch).
  let presence = { grid: false, solar: false, house: false };
  // Bumped by every configuration: a read started before is thrown away.
  let generation = 0;
  let lastCycleAt;
  let chain = Promise.resolve();
  let busy = false;
  let timer = null;
  let stopped = true;

  const refreshWidget = () => gladys.requestWidgetRefresh(WIDGET_KEY);

  const deviceId = () =>
    snapshot ? gladys.externalIds(DEVICE_TYPE, snapshot.id).device : undefined;
  const isAdded = (externalId) =>
    (gladys.devices ?? []).some((device) => device.external_id === externalId);

  async function sendStatus(kind) {
    if (statusSent === kind) {
      return;
    }
    try {
      if (kind === 'ok') {
        await gladys.setConnectionStatus(true);
      } else {
        await gladys.setConnectionStatus(false, STATUS[kind]);
      }
      statusSent = kind; // only once Gladys took it: retried at the next cycle otherwise
    } catch (err) {
      logger.debug(`Connection status not sent (${err.message})`);
    }
  }

  function applyConfig(raw) {
    config = normalizeConfig(raw);
    client = config.baseUrl
      ? createClient({
          baseUrl: config.baseUrl,
          password: config.password,
          fetch: options.fetch,
          timeoutMs: options.timeoutMs,
        })
      : null;
    snapshot = null;
    publishedSignature = null;
    failing = null;
    statusSent = null;
    tracker = createLevelTracker();
    presence = { grid: false, solar: false, house: false };
    generation += 1;
  }

  /** One read of the system; throws a HomevoltError. */
  async function read() {
    const parsed = parseEms(await client.getEms());
    if (!parsed) {
      throw new HomevoltError(ERROR_KINDS.DATA, 'no EMS in the answer');
    }
    return parsed;
  }

  async function onFailure(err) {
    const kind = err instanceof HomevoltError ? err.kind : ERROR_KINDS.DATA;
    if (failing !== kind) {
      // One line when it starts failing, not one per attempt.
      logger.warn(`Homevolt read failed at ${config.baseUrl}: ${kind} (${err.message})`);
      if (failing === null && snapshot) {
        refreshWidget();
      }
    }
    failing = kind;
    await sendStatus(kind);
  }

  async function publishDevice(current) {
    const device = buildDevice(gladys, current, { ...config, presence });
    const signature = JSON.stringify(device);
    if (signature !== publishedSignature) {
      await gladys.publishDiscoveredDevices([device]);
      publishedSignature = signature;
      logger.debug(`Published ${device.name} (${device.features.length} features)`);
    }
    return device;
  }

  async function fireTriggers(previous, current, device) {
    for (const event of tracker.update(current.socPercent)) {
      const name =
        (gladys.devices ?? []).find((candidate) => candidate.external_id === device.external_id)
          ?.name ?? device.name;
      logger.debug(
        `Battery ${event.key === 'battery_full' ? 'reached' : 'below'} ${event.level} %`,
      );
      await gladys
        .publishSceneEvent(event.key, {
          device: device.external_id,
          device_name: name,
          level: event.level,
          battery_level: current.socPercent,
        })
        .catch((err) => logger.warn(`Scene event ${event.key} refused (${err.message})`));
    }
    if (previous?.status !== current.status) {
      refreshWidget();
    }
  }

  /** Read, publish what changed, fire the triggers. */
  async function poll() {
    if (!client) {
      await sendStatus('notConfigured');
      return;
    }
    const started = generation;
    let current;
    try {
      current = await read();
    } catch (err) {
      if (started === generation) {
        await onFailure(err);
      }
      return;
    }
    if (started !== generation) {
      return; // the configuration changed during the read
    }
    presence = {
      grid: presence.grid || current.grid !== null,
      solar: presence.solar || current.solar !== null,
      house: presence.house || current.housePowerW !== null,
    };
    if (failing !== null) {
      logger.info(`Homevolt reachable again at ${config.baseUrl}`);
      refreshWidget();
    } else if (!snapshot) {
      logger.info(`Connected to Homevolt ${current.model ?? ''} at ${config.baseUrl}`);
    }
    failing = null;
    await sendStatus('ok');
    const previous = snapshot;
    snapshot = current;
    const device = await publishDevice(current);
    if (!isAdded(device.external_id)) {
      return;
    }
    const states = buildStates(gladys, current, {
      language: config.language,
      features: featureSpecs(current, presence),
    });
    await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    await fireTriggers(previous, current, device);
  }

  /**
   * One read, never two at a time. The timer and onPoll skip a read when one
   * is running or ran recently; a forced read (configuration, scan, device
   * added) waits for its turn. After a refused password the timer stops
   * reading (the Homevolt backs off on wrong passwords) until the next forced
   * read, e.g. the configuration saved again.
   */
  async function cycle({ force = false, minGap = 0.5 } = {}) {
    if (busy && !force) {
      await chain;
      return;
    }
    const run = chain.then(async () => {
      if (!force) {
        if (failing === ERROR_KINDS.AUTH) {
          logger.debug('Password refused: waiting for a new configuration');
          return;
        }
        if (lastCycleAt !== undefined && now() - lastCycleAt < config.pollIntervalMs * minGap) {
          return;
        }
      }
      lastCycleAt = now();
      busy = true;
      try {
        await poll();
      } catch (err) {
        logger.error(`Read cycle failed (${err.message})`);
      } finally {
        busy = false;
      }
    });
    chain = run.catch(() => {});
    await run;
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (!timers || stopped) {
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      try {
        await cycle();
      } finally {
        schedule();
      }
    }, config.pollIntervalMs);
    timer.unref?.();
  }

  async function restart(raw) {
    stop();
    applyConfig(raw);
    stopped = false;
    lastCycleAt = undefined;
    schedule();
    await cycle({ force: true });
    refreshWidget();
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    timer = null;
  }

  // Resolved once the first configuration is applied.
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const whenReady =
    (fn) =>
    async (...args) => {
      await ready;
      return fn(...args);
    };

  gladys.on('connected', async () => {
    try {
      await restart(await gladys.getConfig());
    } catch (err) {
      logger.error('Initialization failed', err);
    } finally {
      resolveReady();
    }
  });
  gladys.on('disconnected', () => stop());

  gladys.onConfigUpdated(
    whenReady(async (raw) => {
      logger.info('Configuration updated');
      await restart(raw);
    }),
  );

  gladys.onScanRequest(
    whenReady(async () => {
      publishedSignature = null;
      await cycle({ force: true });
    }),
  );

  gladys.onPoll(
    whenReady(async (device) => {
      if (device.external_id === deviceId()) {
        await cycle({ minGap: 0.9 });
      }
    }),
  );

  // A device just added (or updated): the SDK forgot its published values,
  // every state is sent again now, and the widgets re-pull.
  const onDeviceAdded = whenReady(async (device) => {
    if (device.external_id === deviceId()) {
      await cycle({ force: true });
      refreshWidget();
    }
  });
  gladys.onDeviceCreated(onDeviceAdded);
  gladys.onDeviceUpdated(onDeviceAdded);
  gladys.onDeviceDeleted(() => refreshWidget());

  gladys.onAction(
    ACTION_KEYS.TEST_CONNECTION,
    whenReady(async () => {
      if (!client) {
        throw new ActionFailure(STATUS.notConfigured);
      }
      let current;
      try {
        current = await read();
      } catch (err) {
        throw new ActionFailure(STATUS[err.kind] ?? STATUS[ERROR_KINDS.DATA]);
      }
      logger.info('Connection test: the Homevolt answers');
      const clamps = (lang) => {
        const found = [];
        if (current.grid) {
          found.push(pick(ACTION_TEXT.grid, lang));
        }
        if (current.solar) {
          found.push(pick(ACTION_TEXT.solar, lang));
        }
        return found.length ? found.join(', ') : pick(ACTION_TEXT.none, lang);
      };
      return Object.fromEntries(
        Object.keys(localize(ACTION_TEXT.none)).map((lang) => [
          lang,
          ACTION_TEXT.success[lang](
            current.model ? `Homevolt ${current.model}` : 'Homevolt',
            current.units,
            current.socPercent === null
              ? pick(ACTION_TEXT.unknown, lang)
              : formatNumber(current.socPercent, lang, 1),
            clamps(lang),
          ),
        ]),
      );
    }),
  );

  gladys.onWidgetGet(
    WIDGET_KEY,
    whenReady(async (request) =>
      widgetContent({
        request,
        snapshot,
        reachable: failing === null,
        deviceExternalId: deviceId(),
        devices: gladys.devices ?? [],
        gladys,
      }),
    ),
  );

  return {
    ready,
    cycle,
    get snapshot() {
      return snapshot;
    },
    stop,
  };
}
