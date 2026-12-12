# Turbo Tommy

Futuristisch racespel voor de tablet, gemaakt door Tommy (8) en papa, samen met AI.
Waar we heen willen: F1 meets F-Zero meets Burnout. Met upgrades word je op den duur een halve straaljager die tegenstanders uitschakelt met raketten. We beginnen simpel.

![Racen in v0.1](docs/screenshots/v0.1/3-race.png)

## Spelen

Open de website in Chrome op de tablet en tik op **RACEN!**. Tip: in Chrome via ⋮ > *Toevoegen aan startscherm*, dan staat hij als app tussen de andere apps.

- Gas geven gaat vanzelf.
- Linkerkant van het scherm vasthouden = naar links, rechterkant = naar rechts. Op een computer: pijltjes of A/D.
- Groene pijlenvakken op de weg geven een **boost**.
- 3 ronden tegen 3 computerauto's. Je beste tijden worden bewaard.
- In de **Garage** stel je je eigen racewagen samen: vorm, kleur, tweede kleur, patroon en neongloed. Of tik op *Verras me*.

## Hoe ons spel groeit

Elke versie met screenshots staat in het [logboek](docs/LOGBOEK.md).

## Techniek

- Gewone webpagina met [three.js](https://threejs.org) (3D). Geen build-stap: `index.html` openen via een webserver is genoeg (`python3 -m http.server`).
- `src/track.js`: het circuit (controlepunten) en de 3D-wereld eromheen.
- `src/car.js`: de auto, opgebouwd uit blokjes, plus de garage-opties.
- `src/main.js`: menu, garage, race, besturing, computerauto's, camera.
- `vendor/`: three.js (MIT-licentie).
- `test/screenshots.py`: maakt de screenshots voor het logboek. `test/balance.py`: kijkt of het spel niet te makkelijk of te moeilijk is.
- Online via Cloudflare (`wrangler.jsonc`), automatisch vanaf `main`.
