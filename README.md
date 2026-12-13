# Turbo Tommy

Futuristisch racespel voor de tablet, gemaakt door Tommy (8) en papa, samen met AI.
Waar we heen willen: F1 meets F-Zero meets Burnout. Met upgrades word je op den duur een halve straaljager die tegenstanders uitschakelt met raketten. We beginnen simpel.

![Straaljager in v0.6](docs/screenshots/v0.6/9-straaljager.png)

## Spelen

Speel op **https://dutchtrickle.github.io/TurboTommy/** (Chrome op de tablet), tik op **RACEN!** en kies een circuit. Tip: in Chrome via ⋮ > *Toevoegen aan startscherm*, dan staat hij als app tussen de andere apps.

- **v0.9 Grand Prix** — kies op het startscherm of in de garage een klasse. F1 stuurt scherp, Endurance haalt de hoogste snelheid en Road trekt snel op en verliest minder snelheid langs de vangrail. Iedere klasse heeft eigen records. Oude tijden blijven bij Endurance. Tik op *Bekijk de straaljager* voor een voorproefje. Probeer een koptelefoon om te horen aan welke kant de andere auto’s rijden.
- **Combo** — pak binnen zeven seconden na een stunt opnieuw een boost, turbo, driftboost, straaljager of takedown. Het balkje laat zien hoeveel tijd je hebt. Je langste reeks wordt per circuit bewaard bij de finish.
- Gas geven gaat vanzelf.
- Linkerkant van het scherm vasthouden = naar links, rechterkant = naar rechts. Op een computer: pijltjes of A/D.
- Pak de draaiende kristallen. Blauwe pijlen geven **boost**, de gouden bliksem geeft **turbo** en het paarse vliegtuig laat je vliegen.
- Houd je bij hoge snelheid lang een kant vast, dan ga je **driften**. Drift je lang genoeg, dan krijg je een drift boost.
- Ram tegenstanders opzij tegen de muur of knal er hard op voor een **takedown**.
- Pak een paars vliegtuigkristal en je bent 10 seconden een **straaljager**. Bochten gaan vanzelf. Stuur links en rechts voor de kristallen, en met de rode **VUUR**-knop rechts boven de stuurknop (of spatiebalk) schiet je raketten. Tegenstanders kunnen het kristal ook pakken.
- 5 circuits: **Circuit Tommy** (getekend door Tommy zelf), **De Achtbaan** (met brug), **Vulkaaneiland** (de vulkaan op en af), **Skyloop** (100 m hoge looping) en **Zandvoort** ([bron en licentie](docs/ZANDVOORT.md)). Tegen 11 computerauto's.
- **Niveau 1 t/m 10:** winnen = moeilijker, buiten de top 3 = makkelijker. De tegenstanders stemmen hun tempo af op jouw snelste ronde.
- In het menu: geluid aan/uit en beeld *Super*, *Mooi* (standaard) of *Snel*. Hapert het, dan schakelt het spel zelf terug. Je beste tijden worden bewaard.
- In de **Garage** stel je je eigen racewagen samen: vorm, kleur, tweede kleur, patroon en neongloed. Of tik op *Verras me*.

## Hoe ons spel groeit

De versiegeschiedenis staat in het [logboek](docs/LOGBOEK.md).

## Techniek

- Gewone webpagina met [three.js](https://threejs.org) (3D). Geen build-stap: `index.html` openen via een webserver is genoeg (`python3 -m http.server`).
- `src/track.js`: de circuits (controlepunten, met hoogte) en de 3D-wereld eromheen: weg, brug, tribunes, publiek, bomen, heuvels.
- `src/prizes.js` tekent de drie soorten pickups. `assets/fans.png` bevat de gegenereerde supporters voor de tribunes.
- `src/forest.js` en `assets/forest.png` voor bomen en lokale mist. Op *Snel* vervallen de mistvolumes en boomschaduwen.
- `src/gfx.js`: beeldkwaliteit, lucht, licht, schaduwen, reflecties en nabewerking (gloed, bewegingsonscherpte).
- `src/car.js`: de bolide en straaljager met gedeelde 3D-geometrie, plus de garage-opties.
- `src/main.js`: menu, garage, race, besturing, driften, takedowns, computerauto's, camera.
- `src/audio.js`: alle geluiden, live gemaakt met de Web Audio API (geen geluidsbestanden).
- `vendor/`: three.js en een paar add-ons (lucht, nabewerking), MIT-licentie.
- `test/screenshots.py`: maakt de screenshots voor het logboek. `test/balance.py`: kijkt of het spel niet te makkelijk of te moeilijk is. `test/niveaus.py`: speelt races achter elkaar om het meegroeiende niveau te testen.
- Online via GitHub Pages, automatisch vanaf `main`. (`wrangler.jsonc` staat klaar voor Cloudflare.)
