// -----------------------------------------------------------------------------
// Integration configuration (manifest `config_schema`): defaults and
// normalization, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

import { DEFAULT_LANGUAGE, LANGUAGES } from './i18n.js';

/** Refresh intervals offered, in seconds (strings: the values of a select). */
export const POLL_INTERVALS = ['10', '15', '30', '60'];

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  language: DEFAULT_LANGUAGE,
  host: '',
  password: '',
  poll_interval: '15',
};

/**
 * The base URL of the local web server, from what the user typed: an IP
 * address or a host name, with or without `http://` and a port.
 * @returns {string | null} e.g. `http://192.0.2.10`, null when unusable
 */
export function baseUrlOf(host) {
  const raw = String(host ?? '').trim();
  if (raw === '') {
    return null;
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  // The Homevolt web server speaks plain HTTP on the local network.
  if (!['http:', 'https:'].includes(url.protocol) || url.hostname === '') {
    return null;
  }
  return `${url.protocol}//${url.host}`;
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const language = LANGUAGES.includes(raw.language) ? raw.language : DEFAULT_CONFIG.language;
  const interval = String(raw.poll_interval ?? DEFAULT_CONFIG.poll_interval);
  return {
    language,
    host: String(raw.host ?? '').trim(),
    baseUrl: baseUrlOf(raw.host),
    password: typeof raw.password === 'string' ? raw.password : '',
    pollIntervalMs:
      Number(POLL_INTERVALS.includes(interval) ? interval : DEFAULT_CONFIG.poll_interval) * 1000,
  };
}
