# Homevolt

Liest deinen **Homevolt**-Heimspeicher (Tibber, gebaut von Polarium) im lokalen Netz über seine lokale API:
Batteriestand, Lade- und Entladeleistung, geladene und entladene Energie sowie die Netz-, Solar- und
Hauswerte seiner Stromzangen. Nur Lesen: Die Integration ändert nie eine Einstellung des Speichers.

> **Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Die Integration folgt der Dokumentation der
> lokalen API von Tibber und der Home-Assistant-Integration und wird gegen einen simulierten Homevolt
> getestet. Erzähl uns im Gladys-Forum, was deine Anlage anzeigt.

## Was sie macht

- Ein Gladys-Gerät pro Homevolt-Anlage (ein Stapel aus mehreren Einheiten zählt als eine Anlage).
- Batteriestand, verfügbare Energie, Lade- und Entladeleistung, geladene und entladene Energie
  (Gesamtzähler), Systemtemperatur, Status (lädt, entlädt, Ruhezustand, Alarm).
- Mit den Stromzangen des Homevolt: Netzleistung (Bezug +, Einspeisung −), aus dem Netz bezogene und ins
  Netz eingespeiste Energie, Solarleistung und erzeugte Energie, Hausverbrauch.
- Ein Dashboard-Widget und zwei Szenen-Auslöser: Der Speicher erreicht eine Stufe oder fällt unter eine.

## Voraussetzungen

- Ein Homevolt-Speicher im selben Netz wie Gladys, mit fester IP-Adresse (im Router einstellen).
- Seine **lokale API freigeschaltet** (siehe unten).

### Lokale API freischalten

Der lokale Webserver des Homevolt ist **standardmäßig aus**. Tibber schaltet ihn frei: Wende dich an den
**Tibber-Kundenservice** und bitte um die Freischaltung der lokalen API deines Homevolt. Danach antwortet
sie unter `http://<IP des Homevolt>/ems.json`.

Wurde auf diesem Webserver ein Passwort gesetzt (Benutzer `admin`), gib es in der Konfiguration an. Ohne
Passwort bleibt das Feld leer.

## Konfiguration

| Feld                            | Standard    | Bedeutung                                                                                           |
| ------------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| Sprache der Funktionsnamen      | Französisch | Namen der Funktionen beim Hinzufügen des Geräts (Gladys behält sie danach).                         |
| Adresse des Homevolt            | (Pflicht)   | Seine IP-Adresse, z. B. `192.0.2.10`. Namen `homevolt-….local` werden im Container nicht aufgelöst. |
| Passwort des lokalen Webservers | (leer)      | Nur wenn auf dem Homevolt eines gesetzt wurde (Benutzer `admin`).                                   |
| Aktualisierungsintervall        | 15 Sekunden | 10 s, 15 s, 30 s oder 1 min. Nur geänderte Werte werden an Gladys gesendet.                         |

Speichere, öffne dann den Tab **Entdecken** und füge den Homevolt hinzu. Installierst du die Stromzangen
später, klicke im Tab „Entdecken“ auf **Aktualisieren**, um ihre Funktionen zu erhalten.

## Gerät

| Funktion                                              | Einheit | Hinweise                                                           |
| ----------------------------------------------------- | ------- | ------------------------------------------------------------------ |
| Batteriestand                                         | %       | Mittelwert des Stapels.                                            |
| Verfügbare Energie                                    | kWh     | Was der Speicher noch liefern kann.                                |
| Ladeleistung / Entladeleistung                        | W       | Eine der beiden ist 0.                                             |
| Geladene / Entladene Energie                          | kWh     | Gesamtzähler des Speichers.                                        |
| Systemtemperatur                                      | °C      | Die wärmste Einheit.                                               |
| Status                                                | Text    | Lädt, entlädt, Ruhezustand oder Alarm mit den Worten der Firmware. |
| Netzleistung (Bezug +, Einspeisung −)                 | W       | Nur mit der Netz-Stromzange.                                       |
| Aus dem Netz bezogene / ins Netz eingespeiste Energie | kWh     | Nur mit der Netz-Stromzange.                                       |
| Solarleistung, erzeugte Solarenergie                  | W, kWh  | Nur mit der Solar-Stromzange.                                      |
| Hausverbrauch                                         | W       | Vom Homevolt aus seinen Stromzangen berechnet.                     |

## Energieverfolgung

Die Zähler des Speichers werden als Lade- und Entladeindex der Batterie veröffentlicht, die des Netzes als
Bezugs- und Einspeiseindex und der Solarzähler als Erzeugungsindex. Keiner ist ein Verbrauchsindex des
Hauses: In den Energieansichten von Gladys wird nichts doppelt gezählt.

## Aktionen

**Verbindung testen** (Integrationen → Homevolt → Konfiguration): Liest den Homevolt einmal und zeigt, was
antwortet: Anzahl der Einheiten, Batteriestand, gefundene Stromzangen. Ein Fehler erscheint rot mit seiner
Ursache (keine Antwort, falsches Passwort, lokale API aus).

## Dashboard-Widget

**Homevolt-Speicher**: der Batteriestand als Anzeige, die verfügbare Energie, die Netz-, Solar- und
Hausleistung, wenn die Stromzangen da sind, und eine Statusliste (was der Speicher tut, seine Temperatur,
die Verbindung). Die Kacheln folgen den Werten live. Zwei Einstellungen blenden die Kacheln
Netz/Solar/Haus oder die Statusliste aus.

## Szenen-Auslöser

- **Der Homevolt-Speicher erreicht eine Stufe** (80, 90, 95 oder 100 %): einmal pro Ladung; erst nach
  einem Rückgang um 3 Punkte erneut. 100 % zählt ab 99,5 %.
- **Der Homevolt-Speicher fällt unter eine Stufe** (5 bis 50 %): einmal pro Entladung; erst nach einem
  Anstieg um 3 Punkte über die Schwelle erneut.

Beim ersten Lesen nach einem Neustart wird nichts ausgelöst. Variablen: Gerätename, überschrittene Stufe,
Batteriestand.

## Szenenbeispiele

- Der Speicher ist voll: Warmwasserbereiter oder Spülmaschine mit dem Solarüberschuss starten.
- Der Speicher fällt unter 20 %: eine Nachricht senden oder einen unwichtigen Verbraucher abschalten.

## Aktualisierung und API-Regeln

Eine Anfrage (`GET /ems.json`) pro Aktualisierung, nur im lokalen Netz; nichts läuft über die Tibber-Cloud.
Die Integration liest den Homevolt mit ihrem eigenen Timer im gewählten Intervall, die Abfrage durch Gladys
bleibt als Reserve. Ein stabiler Wert wird alle 6 Stunden erneut gesendet, damit er nie veraltet wirkt.

## Fehlerbehebung

- **„antwortet nicht“**: Prüfe die IP-Adresse und ob Gladys das Netz des Speichers erreicht.
- **„lehnt das Passwort ab“**: Prüfe das Passwort des lokalen Webservers (Benutzer `admin`). Nach einem abgelehnten Passwort liest die
  Integration den Homevolt nicht mehr (er bremst nach falschen Passwörtern), bis du die Konfiguration
  erneut speicherst.
- **„antwortet, aber nicht seine lokale API“**: Die lokale API ist nicht freigeschaltet: Frag den
  Tibber-Kundenservice.
- Starte **Verbindung testen** und setze dann `LOG_LEVEL=debug` für die Details.

## Grenzen

- Nur Lesen: keine Steuerung des Speichers (Modus, Zeitplan, Leistungsgrenzen), mit Absicht.
- Netz-, Solar- und Hauswerte brauchen die Stromzangen des Homevolt.
- Die Bedeutung einiger Zähler stammt aus der Dokumentation und wurde an keiner echten Anlage geprüft:
  Melde, was falsch aussieht.

Diese Integration ist nicht mit Homevolt, Tibber oder Polarium verbunden.
