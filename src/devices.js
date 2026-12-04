// -----------------------------------------------------------------------------
// One Gladys device per Homevolt system (one or several stacked units behind
// one address): the battery, and the grid, solar and house readings of the
// current clamps when they are installed.
//
// Identity: the ECU id of the first unit of /ems.json (the one asked), the
// id the device itself prints in its mDNS name (homevolt-<id>.local).
// Feature keys are forever: never rename one.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
} from '@gladysassistant/integration-sdk';
import { pick } from './i18n.js';
import { STATUS } from './homevolt/parse.js';

export const DEVICE_TYPE = 'system';

/** Bounds of the counters: Gladys wants finite numbers. */
const INDEX_MAX = 10000000;
/** Bounds of the CT readings (a 3 x 40 A connection stays below). */
const SITE_POWER_MAX = 30000;

export const FEATURE = {
  BATTERY_LEVEL: 'battery_level',
  CHARGE_POWER: 'charge_power',
  DISCHARGE_POWER: 'discharge_power',
  REMAINING_ENERGY: 'remaining_energy',
  CHARGE_INDEX: 'charge_index',
  DISCHARGE_INDEX: 'discharge_index',
  TEMPERATURE: 'temperature',
  STATUS: 'status',
  GRID_POWER: 'grid_power',
  GRID_IMPORT_INDEX: 'grid_import_index',
  GRID_EXPORT_INDEX: 'grid_export_index',
  SOLAR_POWER: 'solar_power',
  SOLAR_INDEX: 'solar_index',
  HOUSE_POWER: 'house_power',
};

/** Feature names, per language (40 characters at most). */
export const NAMES = {
  en: {
    battery_level: 'Battery level',
    charge_power: 'Charging power',
    discharge_power: 'Discharging power',
    remaining_energy: 'Energy available',
    charge_index: 'Energy charged',
    discharge_index: 'Energy discharged',
    temperature: 'System temperature',
    status: 'Status',
    grid_power: 'Grid power (import +, export −)',
    grid_import_index: 'Energy imported from the grid',
    grid_export_index: 'Energy exported to the grid',
    solar_power: 'Solar power',
    solar_index: 'Solar energy produced',
    house_power: 'House consumption',
  },
  fr: {
    battery_level: 'Niveau de batterie',
    charge_power: 'Puissance de charge',
    discharge_power: 'Puissance de décharge',
    remaining_energy: 'Énergie disponible',
    charge_index: 'Énergie chargée',
    discharge_index: 'Énergie déchargée',
    temperature: 'Température du système',
    status: 'État',
    grid_power: 'Puissance réseau (import +, export −)',
    grid_import_index: 'Énergie importée du réseau',
    grid_export_index: 'Énergie exportée vers le réseau',
    solar_power: 'Puissance solaire',
    solar_index: 'Énergie solaire produite',
    house_power: 'Consommation de la maison',
  },
  de: {
    battery_level: 'Batteriestand',
    charge_power: 'Ladeleistung',
    discharge_power: 'Entladeleistung',
    remaining_energy: 'Verfügbare Energie',
    charge_index: 'Geladene Energie',
    discharge_index: 'Entladene Energie',
    temperature: 'Systemtemperatur',
    status: 'Status',
    grid_power: 'Netzleistung (Bezug +, Einspeisung −)',
    grid_import_index: 'Aus dem Netz bezogene Energie',
    grid_export_index: 'Ins Netz eingespeiste Energie',
    solar_power: 'Solarleistung',
    solar_index: 'Erzeugte Solarenergie',
    house_power: 'Hausverbrauch',
  },
  es: {
    battery_level: 'Nivel de batería',
    charge_power: 'Potencia de carga',
    discharge_power: 'Potencia de descarga',
    remaining_energy: 'Energía disponible',
    charge_index: 'Energía cargada',
    discharge_index: 'Energía descargada',
    temperature: 'Temperatura del sistema',
    status: 'Estado',
    grid_power: 'Potencia de red (import. +, export. −)',
    grid_import_index: 'Energía importada de la red',
    grid_export_index: 'Energía exportada a la red',
    solar_power: 'Potencia solar',
    solar_index: 'Energía solar producida',
    house_power: 'Consumo de la casa',
  },
};

/** The status feature, in words. */
export const STATUS_TEXT = {
  [STATUS.CHARGING]: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  [STATUS.DISCHARGING]: {
    en: 'Discharging',
    fr: 'En décharge',
    de: 'Entlädt',
    es: 'Descargando',
  },
  [STATUS.IDLE]: { en: 'Idle', fr: 'En veille', de: 'Ruhezustand', es: 'En reposo' },
  [STATUS.ALARM]: { en: 'Alarm', fr: 'Alarme', de: 'Alarm', es: 'Alarma' },
};

/** The text of the status feature: the word, and the alarms as the firmware words them. */
export function statusText(snapshot, language) {
  if (!snapshot.status) {
    return null;
  }
  const word = pick(STATUS_TEXT[snapshot.status], language);
  if (snapshot.status !== STATUS.ALARM || snapshot.alarms.length === 0) {
    return word;
  }
  return `${word}: ${snapshot.alarms.join(', ')}`.slice(0, 250);
}

const ceilTo = (value, step) => Math.ceil(value / step) * step;

/** The power bound of the battery: its rated power with a margin (charge limit 6028 W for 6000 W). */
function batteryPowerMax(snapshot) {
  return snapshot.ratedPowerW ? ceilTo(snapshot.ratedPowerW * 1.25, 1000) : 15000;
}

/** The clamps an answer shows. */
export const presenceOf = (snapshot) => ({
  grid: snapshot.grid !== null,
  solar: snapshot.solar !== null,
  house: snapshot.housePowerW !== null,
});

/**
 * The features of a system: the battery, and the clamps seen so far.
 * @param {object} snapshot
 * @param {{ grid: boolean, solar: boolean, house: boolean }} [presence] clamps ever seen
 * @returns {Array<{ key, category, type, unit?, min, max, value(snapshot, language) }>}
 */
export function featureSpecs(snapshot, presence = presenceOf(snapshot)) {
  const powerMax = batteryPowerMax(snapshot);
  const capacityKwh = snapshot.ratedCapacityWh ? ceilTo(snapshot.ratedCapacityWh / 1000, 1) : 100;
  const specs = [
    {
      key: FEATURE.BATTERY_LEVEL,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.BATTERY_LEVEL,
      unit: U.PERCENT,
      min: 0,
      max: 100,
      value: (s) => s.socPercent,
    },
    {
      key: FEATURE.CHARGE_POWER,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.CHARGE_POWER,
      unit: U.WATT,
      min: 0,
      max: powerMax,
      value: (s) => s.chargePowerW,
    },
    {
      key: FEATURE.DISCHARGE_POWER,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.DISCHARGE_POWER,
      unit: U.WATT,
      min: 0,
      max: powerMax,
      value: (s) => s.dischargePowerW,
    },
    {
      key: FEATURE.REMAINING_ENERGY,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.BATTERY_ENERGY_REMAINING,
      unit: U.KILOWATT_HOUR,
      min: 0,
      max: capacityKwh,
      value: (s) => s.remainingKwh,
    },
    {
      key: FEATURE.CHARGE_INDEX,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.CHARGE_INDEX,
      unit: U.KILOWATT_HOUR,
      min: 0,
      max: INDEX_MAX,
      value: (s) => s.chargedKwh,
    },
    {
      key: FEATURE.DISCHARGE_INDEX,
      category: C.BATTERY_STORAGE,
      type: T.BATTERY_STORAGE.DISCHARGE_INDEX,
      unit: U.KILOWATT_HOUR,
      min: 0,
      max: INDEX_MAX,
      value: (s) => s.dischargedKwh,
    },
    {
      key: FEATURE.TEMPERATURE,
      category: C.DEVICE_TEMPERATURE_SENSOR,
      type: T.SENSOR.DECIMAL,
      unit: U.CELSIUS,
      min: -40,
      max: 100,
      value: (s) => s.temperatureC,
    },
    {
      key: FEATURE.STATUS,
      category: C.TEXT,
      type: T.TEXT.TEXT,
      min: 0,
      max: 0,
      text: true,
      value: (s, language) => statusText(s, language),
    },
  ];
  if (presence.grid) {
    specs.push(
      {
        key: FEATURE.GRID_POWER,
        category: C.GRID_SENSOR,
        type: T.GRID_SENSOR.POWER,
        unit: U.WATT,
        min: -SITE_POWER_MAX,
        max: SITE_POWER_MAX,
        value: (s) => s.grid?.powerW ?? null,
      },
      {
        key: FEATURE.GRID_IMPORT_INDEX,
        category: C.GRID_SENSOR,
        type: T.GRID_SENSOR.INPUT_INDEX,
        unit: U.KILOWATT_HOUR,
        min: 0,
        max: INDEX_MAX,
        value: (s) => s.grid?.importedKwh ?? null,
      },
      {
        key: FEATURE.GRID_EXPORT_INDEX,
        category: C.GRID_SENSOR,
        type: T.GRID_SENSOR.OUTPUT_INDEX,
        unit: U.KILOWATT_HOUR,
        min: 0,
        max: INDEX_MAX,
        value: (s) => s.grid?.exportedKwh ?? null,
      },
    );
  }
  if (presence.solar) {
    specs.push(
      {
        key: FEATURE.SOLAR_POWER,
        category: C.ENERGY_PRODUCTION_SENSOR,
        type: T.ENERGY_PRODUCTION_SENSOR.POWER,
        unit: U.WATT,
        min: 0,
        max: SITE_POWER_MAX,
        // A clamp reads a few negative watts at night.
        value: (s) => (s.solar?.powerW == null ? null : Math.max(0, s.solar.powerW)),
      },
      {
        key: FEATURE.SOLAR_INDEX,
        category: C.ENERGY_PRODUCTION_SENSOR,
        type: T.ENERGY_PRODUCTION_SENSOR.INDEX,
        unit: U.KILOWATT_HOUR,
        min: 0,
        max: INDEX_MAX,
        value: (s) => s.solar?.importedKwh ?? null,
      },
    );
  }
  if (presence.house) {
    specs.push({
      key: FEATURE.HOUSE_POWER,
      category: C.HOME_OUTPUT_SENSOR,
      type: T.HOME_OUTPUT_SENSOR.POWER,
      unit: U.WATT,
      min: 0,
      max: SITE_POWER_MAX,
      value: (s) => s.housePowerW,
    });
  }
  return specs;
}

/** The Gladys device of a system. */
export function buildDevice(gladys, snapshot, { language, pollIntervalMs, baseUrl, presence }) {
  const ids = gladys.externalIds(DEVICE_TYPE, snapshot.id);
  const names = NAMES[language] ?? NAMES.en;
  return {
    name: snapshot.model ? `Homevolt ${snapshot.model}` : 'Homevolt',
    external_id: ids.device,
    model: snapshot.model ?? undefined,
    should_poll: true,
    poll_frequency: pollIntervalMs,
    params: [
      { name: 'host', value: baseUrl },
      { name: 'units', value: String(snapshot.units) },
    ],
    features: featureSpecs(snapshot, presence).map((spec) => ({
      name: names[spec.key],
      external_id: ids.feature(spec.key),
      category: spec.category,
      type: spec.type,
      ...(spec.unit ? { unit: spec.unit } : {}),
      min: spec.min,
      max: spec.max,
      read_only: true,
      has_feedback: false,
    })),
  };
}

/** The states of a system, in the publishStates format (unknown values left out). */
export function buildStates(gladys, snapshot, { language, features }) {
  const ids = gladys.externalIds(DEVICE_TYPE, snapshot.id);
  const states = [];
  for (const spec of features) {
    const value = spec.value(snapshot, language);
    if (value === null || value === undefined || value === '') {
      continue;
    }
    const id = ids.feature(spec.key);
    states.push(
      spec.text
        ? { device_feature_external_id: id, text: String(value) }
        : { device_feature_external_id: id, state: value },
    );
  }
  return states;
}
