# Betrieb auf klassischem Webhosting (Apache + PHP)

Für Tarife mit FTP-Zugang und PHP, aber ohne Root-Rechte – dort lässt sich
kein Node-Server starten. Die drei Endpunkte, die der Mehrspieler-Betrieb
braucht, liegen deshalb zusätzlich als PHP-Fassung bei.

Getestet gegen Apache 2 mit PHP/FPM (z. B. cablelink `[CL MSP] Linux`).

## Was hochgeladen wird

| Datei | Ziel | Größe |
|-------|------|-------|
| `dashboard.html` | Wurzel als `index.html` | 35 KB |
| `chess.html` | Wurzel | ~220 KB |
| `vier.html` | Wurzel | ~90 KB |
| `turnier.html` | Wurzel | ~275 KB |
| `zug.html` und jede weitere `.html` im Projektordner | Wurzel | je nach Datei |
| `manifest.webmanifest`, `sw.js` | Wurzel – für „Zum Startbildschirm" | 2 KB |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Wurzel | 23 KB |
| `stockfish-18-lite-single.js` | Wurzel | 21 KB |
| `stockfish-18-lite-single.wasm` | Wurzel | 7,3 MB |
| `php/.htaccess` | Wurzel als `.htaccess` | 1 KB |
| `php/api/*` | Unterordner `api/` | 5 KB |

Zusammen rund **7,5 MB** – passt in ein 100-MB-Kontingent.

Ergebnis auf dem Webspace:

```
/                        (Wurzel des Uploads)
├── index.html           (die umbenannte dashboard.html – Startseite)
├── chess.html           (Schach)
├── vier.html            (Vier gewinnt)
├── turnier.html         (Stammtisch-Turnier)
├── rutsch.html          (Sauguater Rutsch und Paar-Duell)
├── zug.html             (und jede weitere Anwendung aus dem Projektordner)
├── manifest.webmanifest
├── sw.js
├── icon-192.png, icon-512.png, apple-touch-icon.png
├── stockfish-18-lite-single.js
├── stockfish-18-lite-single.wasm
├── geo.js
├── .htaccess
└── api/
    ├── .htaccess
    ├── health.php
    ├── hist.php
    ├── muell.php
    ├── reset.php
    ├── speed.php
    ├── state.php
    ├── turnier.php
    ├── rutsch.php
    ├── party-karriere.php
    ├── party-vergleich.php
    ├── party-fragen.php
    └── party-orte.php
```

Die Dateien `api/state.txt` (Spielstand) und `api/hist.txt` (vergangene
Partien) legt PHP selbst an – für jedes weitere Spiel ein eigenes Paar,
`api/state-vier.txt` und `api/hist-vier.txt`. Welches gemeint ist, sagt der
Parameter `?spiel=`; ohne ihn bleibt es beim Schach.

Das Stammtisch-Turnier (`turnier.html`) hat einen eigenen Endpunkt,
`api/turnier.php`, und legt seinen Stand in `api/turnier-state.php` ab, dazu
eine Sicherung `api/turnier-backup.php` (alle zehn Änderungen erneuert) und die
leere Sperrdatei `api/turnier-lock.php`. Geschrieben wird erst daneben und dann
umbenannt; ist der Stand trotzdem einmal unlesbar, gilt die Sicherung. Stand
und Sicherung beginnen mit einer PHP-Zeile, die sofort abbricht – ein Aufruf im
Browser liefert deshalb nichts, obwohl dort auch die Schiffe für Schiffe
versenken liegen. Die Quizduelle holen ihre Fragen aus den Datendateien
`api/party-karriere.php`, `api/party-vergleich.php` und
`api/party-fragen.php`; fehlt eine davon, tauchen diese Spiele bei der
Abstimmung nicht auf.

**Ortsraten** (Welt, Österreich, Bei uns daheim) braucht `api/party-orte.php` mit den Orten und
`geo.js` mit Landkarte und Rundum-Ansicht; `geo.js` lädt die Seite erst, wenn jemand Ortsraten
spielt. Die Bilder selbst liegen nicht am eigenen Server: Straßenaufnahmen kommen von
[Panoramax](https://panoramax.xyz), Rundum-Fotos und Ortsfotos von Wikimedia Commons, die Karte
von OpenStreetMap. Urheber und Lizenz stehen bei jeder Auflösung. Ohne Internet gibt es also keine
Bilder.

**Eigene Orte:** in `api/party-orte.php` eine Zeile dazu, am einfachsten mit einem Foto von Wikimedia
Commons: `id` (eindeutig), `in` (`w` Welt, `a` Österreich, `d` daheim, auch mehrere), `n` (Name),
`g` (Land bzw. Ort), `la` und `lo` (Koordinaten), `a` (`f` Foto, `p` Rundum-Foto), `f` (Pfad hinter
`commons/`, also `8/87/Dateiname.jpg`), `von` (Urheber) und `li` (Lizenz). Das Foto muss breiter als
1920 Pixel sein, ein Rundum-Foto breiter als 3840.

**Eigene Schmäh-Fragen:** in `api/party-fragen.php`, je Frage `q` (Text mit `____` als Lücke),
`a` (richtige Antwort), `d` (drei Ersatz-Lügen) und `i` (Zusatz bei der Auflösung).

**Fußballdaten:** [salimt/football-datasets](https://github.com/salimt/football-datasets)
(Transfermarkt), Stand September 2025; ein paar ältere Karrieren sind von Hand ergänzt.
Wechsel danach fehlen.

Zeigt die Seite oben „Testmodus ohne Server", erreicht sie den Endpunkt nicht.

**Turnierleitung:** Über „Turnierleitung" oben rechts lässt sich eine PIN festlegen.
Danach dürfen nur angemeldete Geräte Namen, Bots, Auslosung und Ergebnisse
ändern oder Partien neu starten; spielen kann weiterhin jeder. Gespeichert wird
nur ein Hash. PIN vergessen: `api/turnier-state.php` und
`api/turnier-backup.php` per SFTP löschen – das Turnier beginnt dann neu.

**Belastungstest:** `node deploy/turnier-test.js https://…/api/turnier.php [PIN]`
lässt acht Geräte gleichzeitig ein ganzes Turnier spielen und meldet Fehler,
Konflikte und Antwortzeiten. Er **setzt das Turnier zurück**.

**Sauguater Rutsch** (`rutsch.html`) redet nur mit `api/rutsch.php`. Jede
Runde ist eine eigene Datei `api/rutsch-raum-XXXX.php` mit dem vierstelligen
Code im Namen; auch sie beginnt mit einer PHP-Zeile, die sofort abbricht. Räume,
die 20 Stunden niemand angefasst hat, löscht das Skript beim nächsten neuen Raum
selbst. Fragen und Sauregeln stehen als Listen im Skriptteil von
`rutsch.html` (`FRAGEN`, `REGEL`, `PAAR`): einfach Zeilen ergänzen, am
Server ist nichts anzupassen. Die gemalten Bilder (mit Google Gemini erstellt)
stecken als WebP in der Seite, `rutsch.html` ist darum knapp 3 MB groß und
braucht keine Bilddateien daneben.

## Schritte

1. **Dateien per FTP/SFTP hochladen**, Struktur wie oben. `dashboard.html`
   in `index.html` umbenennen, damit die Adresse ohne Dateinamen die
   Startseite zeigt; `chess.html` und `vier.html` behalten ihre Namen.
   Die `.wasm`-Datei **binär** übertragen (die meisten Programme machen das
   automatisch; bei FileZilla notfalls unter *Übertragung → Übertragungstyp
   → Binär* erzwingen).
2. **Schreibrechte für `api/`** setzen – PHP muss dort die Zustandsdatei
   anlegen. Im FTP-Programm Rechte auf `755` stellen; klappt das nicht,
   `775` oder `777` versuchen.
3. **Aufrufen**: `https://gg2.members.cablelink.at/` zeigt die Startseite
   mit Wetter und Anwendungsauswahl, `…/chess.html` das Schachspiel,
   `…/vier.html` Vier gewinnt. Beide erkennen die PHP-Endpunkte selbst –
   kein URL-Zusatz nötig, und jedes hat seine eigene Ablage
   (`api/state.txt` bzw. `api/state-vier.txt`).

Prüfen lässt sich der Server-Teil direkt:
`https://…/api/health.php` muss `{"ok":true,"backend":"php","writable":true}`
liefern. Steht dort `"writable":false`, fehlen die Schreibrechte aus
Schritt 2.

## Hochladen per Skript (Windows)

Statt von Hand: `deploy\deploy-sftp.bat` überträgt alle Dateien, legt `api/`
an und setzt die Schreibrechte.

Einmalig vorbereiten:

1. `deploy\deploy.config.example.bat` kopieren, in `deploy.config.bat`
   umbenennen und Benutzernamen eintragen.
2. Mehr ist nicht nötig – das Passwort fragt das Skript bei **jedem** Lauf
   ab und speichert es nirgends.

`deploy.config.bat` ist von `.gitignore` ausgeschlossen und landet nicht im
Repository.

Danach genügt ein Doppelklick auf `deploy-sftp.bat`. Am Ende nennt es die
Adressen beider Spiele und die Prüf-URL.

**Vor der Übertragung fragt es, ob der Stand von GitHub geholt werden soll:**

```
=== Git ===
  Ordner: C:\Users\…\offline-chess
  Zweig:  main
  Vorher von GitHub aktualisieren? [J/n]
```

Enter bedeutet ja; dann läuft `git pull --ff-only` und der neue Stand wird
mit Kurzfassung angezeigt. Schlägt das fehl – meist wegen eigener Änderungen
im Ordner –, fragt das Skript, ob trotzdem der vorhandene Stand hochgeladen
werden soll, statt es stillschweigend zu tun. Ohne Git im System oder
außerhalb eines Repositorys entfällt die Frage.

Wer sie dauerhaft nicht will, trägt in `deploy.config.bat`
`set "GIT_PULL=ja"` oder `set "GIT_PULL=nein"` ein.

### Ohne Passwortabfrage: SSH-Schlüssel

Das Windows-eigene `sftp` nimmt **kein** Passwort aus einer Datei entgegen –
OpenSSH verweigert das absichtlich. Wer nicht bei jedem Lauf tippen will,
hinterlegt einen Schlüssel; danach fragt nichts mehr, und es liegt auch kein
Passwort im Klartext herum.

1. **Schlüssel erzeugen.** Der Ordner `.ssh` muss vorher da sein –
   `ssh-keygen` legt ihn nicht selbst an. **Die beiden Konsolen schreiben
   Umgebungsvariablen verschieden**; in PowerShell würde `%USERPROFILE%`
   wörtlich genommen und die Antwort lautet „Pfad nicht gefunden".

   PowerShell:

   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh"
   ssh-keygen -t ed25519 -C "deploy webspace" -f "$env:USERPROFILE\.ssh\gg2_deploy"
   ```

   Eingabeaufforderung:

   ```
   mkdir %USERPROFILE%\.ssh
   ssh-keygen -t ed25519 -C "deploy webspace" -f %USERPROFILE%\.ssh\gg2_deploy
   ```

   Eine Passphrase ist sinnvoll: Der Windows-Dienst *OpenSSH Authentication
   Agent* merkt sie sich nach einmaligem `ssh-add …\.ssh\gg2_deploy`.
   Läuft der Dienst nicht, fragt sonst der Schlüssel statt des Servers – dann
   entweder den Dienst starten oder ohne Passphrase erzeugen.

   Fehlt `ssh-keygen` ganz (`Get-Command ssh-keygen` findet nichts), unter
   *Einstellungen → Apps → Optionale Features* den **OpenSSH-Client**
   nachinstallieren.

2. **Öffentlichen Teil zum Hoster bringen.** Inhalt anzeigen – PowerShell
   `Get-Content "$env:USERPROFILE\.ssh\gg2_deploy.pub"`, cmd
   `type %USERPROFILE%\.ssh\gg2_deploy.pub`. Es ist eine einzige Zeile,
   sie beginnt mit `ssh-ed25519`.

   Am besten über die Oberfläche des Hosters (Punkt *SSH-Schlüssel*). Gibt es
   den nicht, von Hand in die Datei `.ssh/authorized_keys` im **Heimat**-
   Verzeichnis des SFTP-Kontos:

   Verbinden mit `sftp benutzer@gg2.members.cablelink.at`, dann diese Zeilen
   einzeln eingeben (**ohne** den `sftp>`-Prompt – der steht schon da):

   ```
   pwd
   ls -a
   mkdir .ssh
   chmod 700 .ssh
   put C:/Users/…/.ssh/gg2_deploy.pub .ssh/authorized_keys
   chmod 600 .ssh/authorized_keys
   bye
   ```

   Gibt es dort schon eine `authorized_keys`, erst herunterladen und die Zeile
   anhängen – `put` überschreibt sie sonst.

   **Erst `pwd` und `ls -a` ansehen.** Stehen dort `index.html` und `api/`,
   dann ist `/` das Web-Verzeichnis und nicht das Heimatverzeichnis des
   Kontos. Dann greift die Schlüsselanmeldung meist gar nicht – der
   SSH-Dienst sucht `authorized_keys` woanders –, und die Datei wäre
   obendrein öffentlich abrufbar. In dem Fall wieder wegräumen und den
   Schlüssel über die Oberfläche des Hosters hinterlegen. Zur Sicherheit
   sperrt die mitgelieferte `.htaccess` Punktdateien; prüfen lässt es sich
   mit `https://…/.ssh/authorized_keys`, das 403 oder 404 liefern muss.

3. **Eintragen** in `deploy.config.bat` – dort gilt wieder die
   cmd-Schreibweise, die Datei wird von cmd gelesen:

   ```bat
   set "SFTP_KEY=%USERPROFILE%\.ssh\gg2_deploy"
   ```

   Das Skript meldet dann *(Anmeldung mit Schluessel …)* und läuft ohne
   Abfrage durch. Zeigt der Eintrag ins Leere, sagt es das und fragt wie
   bisher das Passwort ab.

Probe vor dem ersten Einsatz: `sftp -i %USERPROFILE%\.ssh\gg2_deploy
benutzer@gg2.members.cablelink.at` muss ohne Passwortabfrage öffnen. Tut es
das nicht, mit `-v` nachsehen – meist fehlen die Rechte auf `.ssh`
(700/600) oder der Tarif erlaubt keine Schlüsselanmeldung.

Der WinSCP-Rückfallweg kennt diese Schlüssel nicht (er bräuchte eine
umgewandelte `.ppk`) und fragt weiterhin das Passwort ab.

Voraussetzung ist eines von beidem:

- **OpenSSH-Client** – in Windows 10/11 meist vorhanden und der bevorzugte
  Weg: `sftp` fragt das Passwort selbst ab, verdeckt, und das Skript
  bekommt es nie zu sehen. Fehlt er, unter *Einstellungen → Apps →
  Optionale Features* nachinstallieren.
- **WinSCP** (winscp.net) – Rückfallebene, falls `sftp` fehlt. Auch hier
  wird das Passwort verdeckt abgefragt; es liegt allerdings kurz in einer
  temporären Skriptdatei, die sofort nach der Übertragung gelöscht wird.

## Startseite

`dashboard.html` liegt als `index.html` in der Wurzel. Den Platz bekommen
die **Anwendungen**; Wetter und Abfuhr stehen als schmale Zeilen darüber und
klappen auf, wer mehr sehen will – die Einstellung merkt sich der Browser.
Wie das Spiel ist es eine einzelne Datei ohne Abhängigkeiten; PHP braucht
davon nur die Abfuhrzeile.

**Wetter** kommt von [Open-Meteo](https://open-meteo.com/) – frei nutzbar,
ohne Schlüssel und ohne Anmeldung, direkt aus dem Browser des Besuchers
abgefragt (der Webspace selbst holt nichts). In der Zeile stehen Temperatur,
Zustand, Regenwahrscheinlichkeit, Wind und Sonnenuntergang; aufgeklappt
kommen die nächsten 24 Stunden, sieben Tage und die Nebenwerte dazu. Die letzte gelungene
Antwort liegt im Browser; ist der Dienst gerade nicht erreichbar, bleibt
dieser Stand mit Altersangabe stehen, statt die Seite leer zu lassen.
Aufgefrischt wird alle 15 Minuten, beim Zurückkehren auf die Seite und über
den Knopf unten links.

**Anderer Ort** ohne Änderung der Datei: `?ort=Salzburg&lat=47.80&lon=13.04`
an die Adresse hängen. Dauerhaft: die Werte in `const ORT={…}` am Anfang des
Skriptteils eintragen.

**Weitere Anwendung** aufnehmen – eine Zeile in derselben Liste:

```js
const APPS=[
  { name:'Schach', datei:'chess.html', icon:'chess',
    text:'Zwei Spieler an zwei Rechnern, Zuschauer, Uhr und Auswertung.' },
  { name:'Vier gewinnt', datei:'vier.html', icon:'vier',
    text:'Vier in eine Reihe - zwei Rechner, Zuschauer, Uhr und Auswertung.' }
];
```

Ein eigenes Sinnbild kommt als SVG in `APPICON` dazu; ohne Eintrag bleibt
die Kachel einfach ohne Bild.

**Die Datei selbst** muss nur im Projektordner liegen: Das Übertragungsskript
nimmt **jede weitere `.html`** von dort mit – `chess.html`, `vier.html`,
`dashboard.html` und die Diagnoseseite `pvtest.html` sind bereits eigens
behandelt, alles andere wird unverändert hochgeladen. Vor der Übertragung listet es auf, was
es gefunden hat:

```
=== Weitere Anwendungen ===
  train.html
  flappy-bird.html
```

Zwei Dinge dazu: Ohne Eintrag in `APPS` ist die Seite zwar hochgeladen, aber
von der Startseite aus nicht erreichbar. Und liegt die Datei nicht im
Repository (wie `flappy-bird.html`, die in `.gitignore` steht), holt sie ein
`git pull` auf einem anderen Rechner auch nicht – sie existiert dann nur
dort, wo du sie angelegt hast.

### Abfuhrtermine

Die Zeile **Abfuhr** unter dem Wetter zeigt die nächsten vier Termine; was
in den nächsten zwei Tagen ansteht, ist gelb. Sie erscheint nur, wenn es
Daten gibt – ohne Einrichtung bleibt die Seite unverändert.

Die Daten kommen aus einem Abfuhrkalender im ICS-Format. Zwei Wege, je
nachdem was die Gemeinde anbietet, beide in `api/muell.php` oben einstellbar:

1. **Kalender-Adresse**: In `const QUELLE` die `https://…/….ics` eintragen
   (ein `webcal://`-Abo-Verweis geht auch, er wird auf `https` umgesetzt).
   Die Datei wird alle zwölf Stunden geholt und in `api/muell.cache.json`
   zwischengespeichert. Aus Sicherheitsgründen sind nur `https` und der
   Rechner aus dieser Adresse erlaubt – der Endpunkt ist **kein** offener
   Weiterleiter.
2. **Datei von Hand**: Kalender beim Abfallkalender der Gemeinde exportieren,
   als `api/muell.ics` hochladen, `QUELLE` leer lassen. Einmal im Jahr
   erneuern.

Gelesen werden je Termin nur Datum (`DTSTART`) und Bezeichnung (`SUMMARY`);
Vergangenes fällt weg, die nächsten sechs Termine gehen an die Seite.

**Prüfen, ob es klappt:** `https://…/api/muell.php?pruefen=1` holt die Quelle
frisch und sagt, was ankommt – Größe, ob es überhaupt ein Kalender ist, wie
viele Einträge und welcher Termin als nächster gilt. Die Prüfung greift nur
auf die eingetragene Quelle zu; eine Adresse von aussen nimmt der Endpunkt
bewusst nicht entgegen.

```json
{"quelle":"api/muell.ics","art":"Datei","kalender":true,"eintraege":7,
 "kommende_termine":6,"naechster":{"d":"2026-08-29","t":"Restmüll"},
 "ergebnis":"in Ordnung"}
```

**Für Seekirchen am Wallersee** führt der Weg über
<https://www.seekirchen.at/abfallkalender> (GEM2GO/RiS-Kommunal): dort Straße
und Hausnummer wählen, dann steht unter *Ihre Termine im Überblick* der
iCal-Verweis. Weil die Termine je Adresse verschieden sind, hängt die
Kalender-Adresse an genau dieser Auswahl – sie lässt sich nicht allgemein
angeben.

### Zum Startbildschirm hinzufügen

Mit `manifest.webmanifest`, den drei Symbolen und `sw.js` lässt sich die
Startseite auf Handy und Tablet wie eine App ablegen – ohne Adressleiste.

- **Android/Chrome** bietet es von selbst an; zusätzlich erscheint in der
  App-Auswahl eine Kachel *Zum Startbildschirm*.
- **iPhone/iPad** kennt diesen Weg nicht; dort steht die Kachel als
  Anleitung da: *Teilen ▸ Zum Home-Bildschirm*.
- Läuft die Seite bereits als App, verschwindet die Kachel.

`sw.js` fragt **immer zuerst den Server** und greift nur ohne Netz auf den
Zwischenspeicher zurück. Eine neue Fassung ist damit sofort da; es kann
keine alte hängen bleiben. Abrufe unter `api/` werden nie zwischengespeichert.

Wichtig ist der MIME-Eintrag in der `.htaccess`
(`AddType application/manifest+json .webmanifest`) – fehlt er, hält mancher
Server das Manifest für Text und der Browser bietet das Ablegen nicht an.
Und: **Das Ganze braucht HTTPS.** Über `http://` meldet sich kein
Dienstprogramm an.

### Verbindungsmessung

Die Karte **Verbindung** zeigt dreierlei, und die ersten beiden Punkte kosten
so gut wie nichts:

1. **Seitenaufruf** – wie sich die Ladezeit dieser Seite aufteilt (DNS,
   Verbindung, TLS, Wartezeit aufs erste Byte, Übertragung). Die Zahlen
   stehen im Browser ohnehin bereit (`performance`-Schnittstelle), es wird
   nichts zusätzlich abgerufen.
2. **Antwortzeit** – sieben Kopfabfragen auf die Seite selbst, angezeigt wird
   der Median und die Schwankung. Ein paar hundert Bytes.
3. **Durchsatz** – nur auf Knopfdruck: rund 16 MB herunter und 12 MB hinauf,
   je mit einem Zeitbudget von 12 Sekunden. Die letzten fünf Messungen bleiben
   im Browser stehen.

Als Ladung dient beim Download die ohnehin vorhandene Engine-Datei; mit dem
Bereichskopf (`Range`) werden davon 4 MB je Verbindung geholt, vier
Verbindungen parallel – eine allein schöpft schnelle Leitungen nicht aus.
Der Upload geht gegen `api/speed.php`, das die Daten nur zählt und
wegwirft; **gespeichert wird nichts**. Grenze ist 8 MB je Anfrage bzw. was
`post_max_size` zulässt.

Fehlt `speed.php`, wird nur der Download gemessen und die Karte sagt es.

Die Zahlen messen den Weg **zu diesem Server** – eine Untergrenze, kein
Ersatz für einen Anbieter-Test: Ein Shared-Webspace teilt seine Anbindung
mit anderen. Und pro Messung gehen rund 28 MB auf das Traffic-Kontingent,
weshalb Punkt 3 bewusst nicht von selbst läuft.

## Server messen

`deploy/bench.js` misst, was der Webspace unter mehreren gleichzeitigen
Zugriffen leistet – die Frage hinter „reicht das für vier Spieler?". Es
braucht nur Node (ab 18), keine Pakete:

```
node deploy/bench.js https://gg2.members.cablelink.at
```

Gemessen wird in vier Teilen:

1. **Messreihen** – dieselbe Anfrage vielfach: die Startseite (statisch),
   `health.php` (PHP-Start), `state.php` (Datei lesen) und ein 1-KB-POST auf
   `speed.php` (PHP schreibt). Ausgewiesen werden Durchsatz, Median, p95 und
   Maximum – der Median sagt, wie es sich normalerweise anfühlt, p95, wie
   schlecht es im schlechten Fall wird.
2. **Steigerung** – dieselbe Anfrage mit 1, 2, 4, 8 … gleichzeitigen
   Verbindungen. Wächst der Durchsatz nicht mehr mit, ist die Grenze des
   Tarifs erreicht; das Urteil nennt die Stufe.
3. **Dauerlast wie im Spiel** – vier nachgestellte Clients fragen zwanzig
   Sekunden lang jede Sekunde den Spielstand ab, genau wie das Schachspiel.
4. **Urteil** – gescheiterte Anfragen mit Aufschlüsselung nach HTTP-Code,
   die Einschätzung für den Spielbetrieb und die übertragene Menge.

Schalter: `-p` gleichzeitige Verbindungen, `-n` Anfragen je Reihe, `-c`
Clients, `-s` Sekunden Dauerlast, `--stark` hebt die Obergrenzen an.

**Rücksicht:** Das ist ein geteilter Server, die Rechenzeit teilst du dir mit
anderen. Die Vorgaben sind deshalb zurückhaltend (ein Lauf überträgt rund
5 MB und dauert etwa eine Minute); `--stark` nur mit Bedacht und nicht in
Dauerschleife. Und wie beim Durchsatztest der Startseite gilt: gemessen wird
der Weg zu diesem Server, samt eigener Leitung – nicht der Server allein.

## Unterordner

Ein Upload nach `/schach/` funktioniert genauso – die Seite bestimmt ihren
Pfad selbst. Dann liegt `api/` unter `/schach/api/`.

## Passwortschutz

**Ohne Schutz kann jeder, der die Adresse kennt, in laufende Partien
schreiben** – es gibt keine Anmeldung und keine serverseitige Zugprüfung.
Dasselbe gilt für `api/speed.php`: Es speichert zwar nichts, nimmt aber
Daten entgegen und verbraucht damit fremdes Kontingent.
Bei öffentlich erreichbarem Webspace deshalb den vorbereiteten Abschnitt in
der `.htaccess` einkommentieren:

```apache
AuthType Basic
AuthName "Schach"
AuthUserFile /absoluter/pfad/zu/.htpasswd
Require valid-user
```

Die `.htpasswd` legen die meisten Hoster über ihre Oberfläche an
(„Verzeichnisschutz"); den absoluten Pfad zeigt die Oberfläche an. Der
Schutz greift dann auch für `api/` – genau das ist gewollt.

## Unterschiede zum Node-Betrieb

| | Node (LXC/VPS) | PHP-Webhosting |
|---|---|---|
| Übertragung | Ereignisstrom, ~130 ms | Abfrage jede Sekunde |
| Spielstand | Datei, vom Dienst gehalten | `api/state.txt` |
| Aufwand | Container + Dienst | nur FTP-Upload |
| Voraussetzung | Root-Zugang | PHP, Schreibrecht |

Die Sekunden-Abfrage bedeutet: Züge des Gegners erscheinen bis zu eine
Sekunde später. Für eine gemütliche Partie unerheblich, bei Blitzpartien
merkbar.

## Störungen

| Symptom | Ursache |
|---------|---------|
| Lobby erscheint nicht, Untertitel bleibt „Hotseat" | `api/health.php` nicht erreichbar – Ordner falsch benannt oder PHP aus |
| `"writable":false` | Schreibrechte auf `api/` fehlen |
| Partie hängt, Plätze belegt | `curl -X POST https://…/api/reset.php` oder `api/state.txt` per FTP löschen (Vier gewinnt: `…/api/reset.php?spiel=vier` bzw. `api/state-vier.txt`) |
| „Historie kann nicht gespeichert werden (Lesen 404)" | `api/hist.php` wurde nicht mit hochgeladen |
| „… (Schreiben 500)" | Schreibrechte auf `api/` fehlen, siehe `"writable"` in `health.php` |
| Analyse bleibt aus | `.wasm` fehlt, wurde als Text übertragen, oder `.htaccess` mit `AddType application/wasm` fehlt |
| „Upload nicht gemessen (api/speed.php fehlt)" | `speed.php` wurde nicht mit hochgeladen |
| Abfuhr-Zeile fehlt | `muell.php` nicht hochgeladen, oder weder `QUELLE` gesetzt noch `api/muell.ics` vorhanden |
| „Zum Startbildschirm" wird nicht angeboten | Seite über `http://` statt `https://` aufgerufen, oder der MIME-Eintrag für `.webmanifest` fehlt |
| Startseite ohne Wetter | Besucher hat keinen Zugang zu `api.open-meteo.com` (Netzsperre, Werbeblocker); der Hinweis auf der Karte nennt den Grund |
