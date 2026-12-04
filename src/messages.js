// -----------------------------------------------------------------------------
// Texts the container sends to Gladys: the connection status of the
// Configuration screen and the answers of the "Test the connection" action.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './homevolt/client.js';

/** Connection status, by cause (the object itself goes to setConnectionStatus). */
export const STATUS = {
  notConfigured: {
    en: 'Enter the address of your Homevolt in the configuration.',
    fr: 'Indiquez l’adresse de votre Homevolt dans la configuration.',
    de: 'Gib die Adresse deines Homevolt in der Konfiguration an.',
    es: 'Indique la dirección de su Homevolt en la configuración.',
  },
  [ERROR_KINDS.AUTH]: {
    en: 'The Homevolt refused the password: check it in the configuration (user admin).',
    fr: 'Le Homevolt refuse le mot de passe : vérifiez-le dans la configuration (utilisateur admin).',
    de: 'Der Homevolt lehnt das Passwort ab: Prüfe es in der Konfiguration (Benutzer admin).',
    es: 'El Homevolt rechaza la contraseña: compruébela en la configuración (usuario admin).',
  },
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'The Homevolt does not answer: check its address and that it is on the network.',
    fr: 'Le Homevolt ne répond pas : vérifiez son adresse et qu’il est bien sur le réseau.',
    de: 'Der Homevolt antwortet nicht: Prüfe seine Adresse und ob er im Netzwerk ist.',
    es: 'El Homevolt no responde: compruebe su dirección y que esté conectado a la red.',
  },
  [ERROR_KINDS.HTTP]: {
    en: 'The Homevolt answers, but not its local API: Tibber support must enable it (see the documentation).',
    fr: 'Le Homevolt répond, mais pas son API locale : le service client Tibber doit l’activer (voir la documentation).',
    de: 'Der Homevolt antwortet, aber nicht seine lokale API: Der Tibber-Kundenservice muss sie freischalten (siehe Dokumentation).',
    es: 'El Homevolt responde, pero no su API local: el servicio de atención al cliente de Tibber debe activarla (vea la documentación).',
  },
  [ERROR_KINDS.DATA]: {
    en: 'The Homevolt answers without battery data: is this address really a Homevolt?',
    fr: 'Le Homevolt répond sans données de batterie : cette adresse est-elle bien celle d’un Homevolt ?',
    de: 'Der Homevolt antwortet ohne Batteriedaten: Ist diese Adresse wirklich ein Homevolt?',
    es: 'El Homevolt responde sin datos de batería: ¿es realmente la dirección de un Homevolt?',
  },
};

/** "Test the connection": the success message. */
export const ACTION_TEXT = {
  success: {
    en: (name, units, soc, clamps) =>
      `${name} answers: ${units} unit(s), battery at ${soc} %. Current clamps: ${clamps}.`,
    fr: (name, units, soc, clamps) =>
      `${name} répond : ${units} unité(s), batterie à ${soc} %. Pinces de courant : ${clamps}.`,
    de: (name, units, soc, clamps) =>
      `${name} antwortet: ${units} Einheit(en), Batterie bei ${soc} %. Stromzangen: ${clamps}.`,
    es: (name, units, soc, clamps) =>
      `${name} responde: ${units} unidad(es), batería al ${soc} %. Pinzas de corriente: ${clamps}.`,
  },
  grid: { en: 'grid', fr: 'réseau', de: 'Netz', es: 'red' },
  solar: { en: 'solar', fr: 'solaire', de: 'Solar', es: 'solar' },
  none: { en: 'none', fr: 'aucune', de: 'keine', es: 'ninguna' },
  unknown: { en: 'unknown', fr: 'inconnu', de: 'unbekannt', es: 'desconocido' },
};

/** A failed action: Gladys shows a thrown error in red, with this multi-language message. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}
