# Homevolt

Reads your **Homevolt** home battery (Tibber, made by Polarium) on the local network, through its local
API: battery level, charging and discharging power, energy charged and discharged, and the grid, solar and
house readings of its current clamps. Read-only: the integration never changes a setting of the battery.

> **Developed without the hardware: feedback welcome.** The integration follows Tibber's local API
> documentation and the Home Assistant integration, and is tested against a simulated Homevolt. Tell us on
> the Gladys forum what your system shows.

## What it does

- One Gladys device per Homevolt system (a stack of several units counts as one system).
- Battery level, energy available, charging and discharging power, energy charged and discharged (lifetime
  counters), system temperature, status (charging, discharging, idle, alarm).
- With the current clamps of the Homevolt: grid power (import +, export −), energy imported from and
  exported to the grid, solar power and energy produced, house consumption.
- A dashboard widget, and two scene triggers: the battery reaches a level, or drops below one.

## Requirements

- A Homevolt battery on the same network as Gladys, with a fixed IP address (set it in your router).
- Its **local API enabled** (see below).

### Enable the local API

The local web server of the Homevolt is **off by default**. Tibber turns it on: contact **Tibber customer
support** and ask for the local API of your Homevolt to be enabled. Once on, it answers at
`http://<IP of the Homevolt>/ems.json`.

If a password was set on this web server (user `admin`), enter it in the configuration. Without a
password, leave the field empty.

## Configuration

| Field                            | Default    | Meaning                                                                                          |
| -------------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| Language of the feature names    | French     | Names given to the features when the device is added (Gladys keeps them afterwards).             |
| Address of the Homevolt          | (required) | Its IP address, e.g. `192.0.2.10`. `homevolt-….local` names do not resolve inside the container. |
| Password of the local web server | (empty)    | Only if one was set on the Homevolt (user `admin`).                                              |
| Refresh interval                 | 15 seconds | 10 s, 15 s, 30 s or 1 min. Only the values that change are sent to Gladys.                       |

Save, then open the **Discovery** tab and add the Homevolt. If you add the current clamps later, click
**Update** in the Discovery tab to get their features.

## Device

| Feature                                     | Unit   | Notes                                                            |
| ------------------------------------------- | ------ | ---------------------------------------------------------------- |
| Battery level                               | %      | Average of the stack.                                            |
| Energy available                            | kWh    | What the battery can still deliver.                              |
| Charging power / Discharging power          | W      | One of the two is 0.                                             |
| Energy charged / Energy discharged          | kWh    | Lifetime counters of the battery.                                |
| System temperature                          | °C     | The warmest unit.                                                |
| Status                                      | text   | Charging, discharging, idle, or alarm with the firmware's words. |
| Grid power (import +, export −)             | W      | With the grid clamp only.                                        |
| Energy imported from / exported to the grid | kWh    | With the grid clamp only.                                        |
| Solar power, Solar energy produced          | W, kWh | With the solar clamp only.                                       |
| House consumption                           | W      | Computed by the Homevolt from its clamps.                        |

## Energy tracking

The battery counters are published as battery charge and discharge indexes, the grid counters as grid
import and export indexes, and the solar counter as a production index. None of them is a house
consumption index, so nothing is counted twice in the Gladys energy views.

## Actions

**Test the connection** (Integrations → Homevolt → Configuration): reads the Homevolt once and says what
answers: number of units, battery level, current clamps found. A failure is shown in red with its cause
(no answer, wrong password, local API off).

## Dashboard widget

**Homevolt battery**: the battery level as a gauge, the energy available, the grid, solar and house powers
when the clamps are there, and a status list (what the battery does, its temperature, the connection). The
tiles follow the values live. Two settings hide the grid/solar/house tiles or the status list.

## Scene triggers

- **The Homevolt battery reaches a level** (80, 90, 95 or 100 %): once per charge; it fires again only
  after the level dropped 3 points. 100 % counts from 99.5 %.
- **The Homevolt battery drops below a level** (5 to 50 %): once per discharge; it fires again only after
  the level rose 3 points above the threshold.

Nothing fires on the first reading after a restart. Variables: device name, level crossed, battery level.

## Scene examples

- The battery is full: start the water heater or the dishwasher on the solar surplus.
- The battery drops below 20 %: send a message, or stop a non-essential load.

## Refresh and API rules

One request (`GET /ems.json`) per refresh, on the local network only; nothing goes through the Tibber cloud.
The integration reads the Homevolt on its own timer at the chosen interval, and Gladys polling stays as a
fallback. A stable value is sent again every 6 hours so that it never looks stale.

## Troubleshooting

- **"does not answer"**: check the IP address, and that Gladys reaches the battery's network.
- **"refused the password"**: check the password of the local web server (user `admin`). After a refused password the
  integration stops reading the Homevolt (it slows down after wrong passwords) until you save the
  configuration again.
- **"answers, but not its local API"**: the local API is not enabled: ask Tibber customer support.
- Run **Test the connection**, then set `LOG_LEVEL=debug` for the details.

## Limits

- Read-only: no battery control (mode, schedule, power limits), on purpose.
- Grid, solar and house values need the current clamps of the Homevolt.
- The meaning of some counters comes from the documentation and was not checked on a real system: report
  what looks wrong.

This integration is not affiliated with Homevolt, Tibber or Polarium.
