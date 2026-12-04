// -----------------------------------------------------------------------------
// The local web server of the Homevolt EMS (Tibber's "ECU webserver").
//
// Read-only: one GET of /ems.json per cycle (battery, inverter and the CT
// sensors of grid and solar). HTTP Basic authentication, user `admin`, when a
// password is set on the device; none otherwise (the factory default).
// The device backs off exponentially after wrong passwords: a 401 is never
// retried here, and the timer stops reading until the configuration changes.
// Reference: https://github.com/tibber/homevolt-local-api-doc
// -----------------------------------------------------------------------------

export const ENDPOINT_EMS = '/ems.json';
export const DEFAULT_TIMEOUT_MS = 10000;

/** Kinds of failure, each with its own message to the user. */
export const ERROR_KINDS = {
  AUTH: 'auth', // 401/403: wrong or missing password
  UNREACHABLE: 'unreachable', // network error or timeout
  HTTP: 'http', // any other HTTP status (web server off: 404...)
  DATA: 'data', // not JSON, or no EMS in the answer
};

export class HomevoltError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = 'HomevoltError';
    this.kind = kind;
    this.status = status;
  }
}

/**
 * @param {object} options
 * @param {string} options.baseUrl e.g. http://192.0.2.10
 * @param {string} [options.password] web server password (user `admin`)
 * @param {typeof fetch} [options.fetch] test seam
 * @param {number} [options.timeoutMs]
 */
export function createClient({
  baseUrl,
  password = '',
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const headers = { accept: 'application/json' };
  if (password) {
    headers.authorization = `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`;
  }

  async function getJson(path) {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.message);
      throw new HomevoltError(ERROR_KINDS.UNREACHABLE, `no answer (${reason})`);
    }
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel().catch(() => {});
      throw new HomevoltError(ERROR_KINDS.AUTH, `HTTP ${response.status}`, response.status);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new HomevoltError(ERROR_KINDS.HTTP, `HTTP ${response.status}`, response.status);
    }
    try {
      return await response.json();
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new HomevoltError(ERROR_KINDS.UNREACHABLE, 'no answer (timeout)');
      }
      throw new HomevoltError(ERROR_KINDS.DATA, 'the answer is not JSON');
    }
  }

  return {
    baseUrl,
    /** The raw /ems.json answer. */
    getEms: () => getJson(ENDPOINT_EMS),
  };
}
