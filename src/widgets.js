// -----------------------------------------------------------------------------
// The dashboard widget (manifest `widgets`): the battery at a glance.
//
// Tiles bound to the device features (live, they follow the published states):
// battery level, energy available, and the grid, solar and house powers when
// the current clamps are installed. A status list says what the battery does,
// its temperature and whether the system answers. No button: the integration
// only reads.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { DEVICE_TYPE, FEATURE, STATUS_TEXT, featureSpecs } from './devices.js';
import { STATUS } from './homevolt/parse.js';
import { formatNumber, pick } from './i18n.js';

export const WIDGET_KEY = 'battery';

/** Widget texts (tile labels: 24 characters at most, status rows: 40). */
export const TEXT = {
  battery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  available: { en: 'Available', fr: 'Disponible', de: 'Verfügbar', es: 'Disponible' },
  grid: { en: 'Grid', fr: 'Réseau', de: 'Netz', es: 'Red' },
  solar: { en: 'Solar', fr: 'Solaire', de: 'Solar', es: 'Solar' },
  house: { en: 'House', fr: 'Maison', de: 'Haus', es: 'Casa' },
  temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  link: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  online: { en: 'Answers', fr: 'Répond', de: 'Antwortet', es: 'Responde' },
  offline: { en: 'Not answering', fr: 'Ne répond pas', de: 'Antwortet nicht', es: 'No responde' },
  notReady: {
    en: 'No Homevolt yet: set its address in the configuration, then add it from the Discovery tab.',
    fr: 'Pas encore de Homevolt : indiquez son adresse dans la configuration, puis ajoutez-le depuis l’onglet Découverte.',
    de: 'Noch kein Homevolt: Gib seine Adresse in der Konfiguration an und füge ihn dann im Tab „Entdecken“ hinzu.',
    es: 'Todavía no hay Homevolt: indique su dirección en la configuración y añádalo desde la pestaña Descubrimiento.',
  },
};

const STATUS_COLOR = {
  [STATUS.CHARGING]: WIDGET_COLORS.SUCCESS,
  [STATUS.DISCHARGING]: WIDGET_COLORS.INFO,
  [STATUS.IDLE]: WIDGET_COLORS.NEUTRAL,
  [STATUS.ALARM]: WIDGET_COLORS.DANGER,
};

function powerText(watts, lang) {
  return Math.abs(watts) >= 1000
    ? `${formatNumber(watts / 1000, lang, 1)} kW`
    : `${formatNumber(watts, lang, 0)} W`;
}

/** The status row of the battery: what it does, and how hard. */
function batteryRow(snapshot, lang) {
  let value = pick(STATUS_TEXT[snapshot.status], lang);
  if (snapshot.status === STATUS.CHARGING) {
    value += ` · ${powerText(snapshot.chargePowerW, lang)}`;
  } else if (snapshot.status === STATUS.DISCHARGING) {
    value += ` · ${powerText(snapshot.dischargePowerW, lang)}`;
  }
  return { label: pick(TEXT.battery, lang), value, color: STATUS_COLOR[snapshot.status] };
}

const message = (text, lang) => ({
  ttl_seconds: 60,
  components: [{ type: 'text', variant: 'body', text: pick(text, lang) }],
});

/**
 * @param {object} args
 * @param {{ settings?: object, language?: string }} args.request the onWidgetGet request
 * @param {object | null} args.snapshot the last good reading
 * @param {boolean} args.reachable the last read succeeded
 * @param {string | undefined} args.deviceExternalId
 * @param {Array} args.devices the devices added to Gladys
 * @param {object} args.gladys (externalIds)
 */
export function widgetContent({ request, snapshot, reachable, deviceExternalId, devices, gladys }) {
  const lang = request?.language ?? 'en';
  const settings = request?.settings ?? {};
  const added = devices.find((device) => device.external_id === deviceExternalId);
  if (!snapshot || !added) {
    return message(TEXT.notReady, lang);
  }
  const ids = gladys.externalIds(DEVICE_TYPE, snapshot.id);
  // Only the features the device added to Gladys has: clamps installed after
  // it was added need an "Update" in the Discovery tab first.
  const present = Array.isArray(added.features)
    ? new Set(added.features.map((f) => f.external_id.split(':').pop()))
    : new Set(featureSpecs(snapshot).map((spec) => spec.key));
  const tile = (key, label, type = 'value') => ({
    type,
    label: pick(label, lang),
    device_feature: ids.feature(key),
  });

  const components = [
    { type: 'text', variant: 'heading', text: added.name.slice(0, 40) },
    tile(FEATURE.BATTERY_LEVEL, TEXT.battery, 'gauge'),
    tile(FEATURE.REMAINING_ENERGY, TEXT.available),
  ];
  if (settings.show_site !== false) {
    for (const [key, label] of [
      [FEATURE.GRID_POWER, TEXT.grid],
      [FEATURE.SOLAR_POWER, TEXT.solar],
      [FEATURE.HOUSE_POWER, TEXT.house],
    ]) {
      if (present.has(key)) {
        components.push(tile(key, label));
      }
    }
  }
  if (settings.show_status !== false) {
    const items = [];
    if (snapshot.status) {
      items.push(batteryRow(snapshot, lang));
    }
    if (snapshot.temperatureC !== null) {
      items.push({
        label: pick(TEXT.temperature, lang),
        value: `${formatNumber(snapshot.temperatureC, lang, 1)} °C`,
        color: WIDGET_COLORS.NEUTRAL,
      });
    }
    items.push({
      label: pick(TEXT.link, lang),
      value: pick(reachable ? TEXT.online : TEXT.offline, lang),
      color: reachable ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    });
    components.push({ type: 'status', items });
  }
  return { ttl_seconds: 30, components };
}
