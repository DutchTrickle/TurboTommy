# Afspraken voor AI's die aan dit spel werken

- Speler is Tommy (8 jaar), op een Samsung Galaxy Tab A9 (SM-X130, Android, Chrome). Houd het simpel en snel genoeg voor die tablet: geen schaduwen, weinig lampen, instanced meshes waar het kan.
- Alle teksten in het spel in het Nederlands.
- Geen build-stap: gewone ES-modules, three.js staat in `vendor/`.
- Bij elke nieuwe versie:
  1. `VERSION` in `src/main.js` ophogen.
  2. Screenshots maken: `python3 -m http.server 8123` in de repo, dan `python3 test/screenshots.py <versie>`.
  3. Een stukje bovenaan `docs/LOGBOEK.md` met wat er nieuw is en de screenshots.
  4. README bijwerken als de besturing of regels veranderen.
- Bij spelbalans-wijzigingen: `python3 test/balance.py`. Goed rijden (ook met alleen hele knopdrukken, modus 'knoppen') moet net winnen, niet sturen moet laatste worden.
- Op `main` pushen = live op de website (Cloudflare). Papa wil geen PR's mergen.
