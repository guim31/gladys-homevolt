# Homevolt for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration that reads a **Homevolt** home battery
(Tibber, made by Polarium) over its **local API**, on the local network: battery level, charging and
discharging power, energy charged and discharged, temperature and status, plus the grid, solar and house
readings of the Homevolt current clamps. Read-only.

> **Developed without the hardware: feedback welcome.** It follows Tibber's
> [local API documentation](https://github.com/tibber/homevolt-local-api-doc) and the Home Assistant
> integration, and is tested against a simulated Homevolt. Please report what your system shows on the
> [Gladys forum](https://community.gladysassistant.com).

## What you get

- One device per Homevolt system (a stack of units counts as one): battery level, energy available,
  charging and discharging power, energy charged and discharged, system temperature, status.
- With the current clamps: grid power and import/export counters, solar power and production counter,
  house consumption.
- A dashboard widget (battery gauge, grid/solar/house tiles, status list).
- Scene triggers: the battery reaches a level (80 to 100 %), or drops below one (5 to 50 %), once per
  crossing with a 3-point hysteresis.
- A **Test the connection** action in the configuration screen.

## Requirements

- Gladys Assistant **5.1.0** or later.
- A Homevolt on the same network as Gladys, with a fixed IP address.
- Its **local API enabled**: it is off by default, and only Tibber customer support can turn it on.
- The password of its local web server (user `admin`), if one was set.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter `https://github.com/guim31/gladys-homevolt`.
Open the integration, enter the IP address of the Homevolt, save, and add the device from the
**Discovery** tab. The full documentation is in [docs/en.md](docs/en.md) (also in
[French](docs/fr.md), [German](docs/de.md) and [Spanish](docs/es.md)).

## Limits

- Read-only: no battery control (mode, schedule, power limits), on purpose.
- Grid, solar and house values need the Homevolt current clamps.
- `homevolt-<id>.local` names do not resolve inside the integration container: use the IP address.
- The meaning of the energy counters (charged = `energy_consumed`, discharged = `energy_produced`) is
  taken from the documentation and the community integrations, not checked on a real system.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run the integration against the SDK's fake Gladys and a fake Homevolt web server on the
loopback interface. See [CLAUDE.md](CLAUDE.md) for the project rules.

## Credits

- Tibber, for the [Homevolt local API documentation](https://github.com/tibber/homevolt-local-api-doc).
- The Home Assistant [`homevolt` integration](https://www.home-assistant.io/integrations/homevolt)
  (Apache-2.0) by Daniel Hiversen and contributors, and
  [homeassistant-homevolt-local](https://github.com/JohNan/homeassistant-homevolt-local) (MIT) by
  Johan Nenzén: units, signs and meaning of the values. No code was copied from the GPL-licensed
  `pyHomevolt` library.
- Cover: the Homevolt logo, from the Home Assistant
  [brands](https://github.com/home-assistant/brands/tree/master/core_integrations/homevolt) repository.
- Built from the official
  [Gladys integration template](https://github.com/GladysAssistant/integration-template-js).

## License

[Apache-2.0](LICENSE).

This integration is not affiliated with Homevolt, Tibber or Polarium. Homevolt is a trademark of its owner.
