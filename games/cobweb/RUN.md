# Hoflabor v0.3.3

Öffne game/index.html direkt im Browser oder starte im Repository
`node harness/cli/ga.mjs serve games/cobweb`.

## Zehn Level

Über das Auswahlfeld über dem Titel wechselst du zwischen freiem Labor und freigespielten Leveln.
Ein Wechsel startet einen neuen Versuch. Der Browser speichert das höchste freigeschaltete Level.
Nach 120 Monaten muss dein Kontostand auf den Cent genau höher sein als der jedes anderen Hofs.
In der letzten Produktionsperiode gibt es für alle nur noch Verkäufe.
Die zehn Parametersätze stehen in game/rules.js. Die Kosten pro Tier gelten für alle Höfe.

## Freies Labor

Verändere die Produktionszeit vor dem Start. Die übrigen Regler lassen sich jederzeit verändern.
Der Versuch läuft ohne Zeitlimit. Im Büro pausiert die Simulation.
Die neun Höfe mitteln die letzten 1, 2, 3, 4, 5, 6, 9, 12 oder 18 verfügbaren Monatspreise.
Jeder Hof plant 100 Tiere plus ein Neuntel der eingestellten Gesamtreaktion je Euro Abweichung von 200 €.
Die orange Linie zeigt den jeweils höchsten Kontostand der Konkurrenz.
Jedes gezeichnete Tier steht für eine Gruppe derselben Altersstufe.

## Quellcode

Die Marktregeln stehen in `game/rules.js`, die Hofzeichnung in `game/farm.js`. Die Datei `game/main.js` verbindet beide mit den Bedienelementen und den Diagrammen.

## Tests

Mit `node games/cobweb/market.test.mjs` im Repository lassen sich die zehn Level, die Monatsabrechnung und das freie Labor ohne Browser prüfen.

## Sprachen und Version

Die Browsersprache bestimmt die Sprache, ersatzweise Englisch. Mit `?lang=fr` lässt sie sich überschreiben. Nach Änderungen an `game/i18n/*.json` oder der Version in `ga.json` im Repository `node games/cobweb/build-i18n.mjs` ausführen. Das erzeugt die auch offline nutzbare Datei `game/locales.js`.
