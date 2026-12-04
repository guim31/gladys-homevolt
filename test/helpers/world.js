// -----------------------------------------------------------------------------
// A fake Homevolt, the SDK's fake Gladys, a recording logger and the
// integration wired on top, connected.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { startFakeHomevolt } from './fakeHomevolt.js';

/** A logger that keeps every line, for the tests on the logs. */
export function createRecordingLogger() {
  const lines = [];
  const logger = {};
  for (const level of ['debug', 'info', 'warn', 'error']) {
    logger[level] = (text) => lines.push({ level, text: String(text) });
  }
  logger.lines = lines;
  logger.at = (level) => lines.filter((line) => line.level === level);
  logger.clear = () => lines.splice(0, lines.length);
  return logger;
}

/**
 * @param {object} options
 * @param {object} options.answer the /ems.json body
 * @param {object} [options.config] configuration on top of the fake server address
 * @param {string} [options.serverPassword]
 * @param {boolean} [options.addDevices] create the discovered device in Gladys
 * @param {() => number} [options.now]
 */
export async function createWorld({
  answer,
  config = {},
  serverPassword = '',
  addDevices = false,
  now,
  timeoutMs = 2000,
}) {
  const homevolt = await startFakeHomevolt({ answer, password: serverPassword });
  const gladys = createFakeGladys({ config: { host: homevolt.host, ...config } });
  const logger = createRecordingLogger();
  const app = registerHandlers(gladys, { timers: false, now, logger, timeoutMs });
  await gladys.connect();
  if (addDevices) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated({ ...device, id: `id-${device.external_id}` });
    }
  }
  return {
    gladys,
    fake: gladys.fake,
    homevolt,
    app,
    logger,
    async stop() {
      app.stop();
      await gladys.disconnect().catch(() => {});
      await homevolt.close();
    },
  };
}
