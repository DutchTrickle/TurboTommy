# Logboek

Hoe Turbo Tommy groeit, versie voor versie. Nieuwste bovenaan.

## v0.10.0 — Skyloop en Zandvoort (13 december 2026)

- Skyloop heeft een verticale looping van 100 m met een zijwaarts verschoven uitgang, gekleurde geleiders en een reeks klimmen en afdalingen. De race en botsingen blijven in uitgerolde baanruimte. De weg, voertuigen, effecten en camera delen een lokale transformatie. De auto blijft ook bij lage snelheid op de baan. De uitloop is visueel ingekort.
- Zandvoort volgt 118 punten van de [openbare hartlijn](ZANDVOORT.md), herschaald naar 4.259 m. De Hugenholtzbocht en de laatste bocht hellen tot 18 graden. Hoogtes, breedte en duinlandschap zijn benaderingen voor het spel.
- Vijf baankaarten naast elkaar in liggende stand. Elke baan heeft eigen records.
- Test met `node test/grandprix.mjs start banen` voor de start, jet, twee volledige races, de camerastand bovenin en de baanlengte. Geen WebGL-screenshots bij deze test omdat Playwright hier ontbreekt.

## v0.9.1 — Op de startstreep (13 december 2026)

- Alle twaalf auto's blijven tijdens het aftellen op hun plek. De bots kiezen pas na het startsignaal een lijn. GO!, de starttoon en het doven van de lichten vallen nu samen met wegrijden.
- VUUR staat rechts boven de stuurknop. De grootte volgt de schermhoogte en de knop houdt rekening met de veilige schermrand.
- Het asfalt heeft steenslag, lengtenaden, afgesleten verf en dubbele rubberstrepen in remzones. De rood-witte kerbstones hebben voegen, ribbels, afgeschuinde randen en een verhoogde bovenkant. Beide randen gebruiken samen één mesh. De grip is ongewijzigd.

Met `node test/grandprix.mjs start` controleer je de start op alle banen met ingedrukte stuurknop, het verschijnen van VUUR en de vrije ruimte onder het asfalt. De lokale Chromium-installatie ontbrak voor de screenshotserie.

## v0.9 — Grand Prix (13 december 2026)

Kies in het menu of de garage een klasse en start als zevende tussen elf rivalen. De **F1** heeft open wielen en stuurt het scherpst (223 km/u). **Endurance** is het snelst op rechte stukken (238 km/u). De **Road**-coupé trekt het snelst op, rijdt 209 km/u en houdt bij een tik tegen de vangrail meer snelheid vast. Snelheden zijn op vlak asfalt zonder boost.

- Blauwe pijlen, gouden bliksem en een paars vliegtuig hebben nu allemaal dezelfde draaiende kristalkern en lichtboog. De symbolen blijven naar de camera gericht.
- De jet vliegt tien seconden langs de baan, met handmatige zijwaartse besturing. Kruissnelheid 124 m/s (446 km/u), met extra boost 144 m/s (518 km/u). De golfbeweging per meter en de vertraging bergop zijn verwijderd. De jet vliegt over auto's heen en remt voor de landing.
- De tribunes krijgen bewegende rijen supporters uit een voor Turbo Tommy gegenereerde transparante afbeelding. Verder zijn er lichtmasten, gele bochtpijlen, twaalf startvakken en een rondvliegend luchtschip.
- Op Vulkaaneiland liggen de volledige terreinvlakken onder elk wegsegment lager dan het laagste wegeinde, met keerwanden aan de randen.

### Techniek en controle

`src/car.js` bewaart geometrie per klasse en vorm, `src/main.js` bevat de eigenschappen, de moeilijkheid en de vlieglijn. De bestaande recordsleutel blijft bij Endurance. F1 en Road hebben ieder een eigen achtervoegsel. Het spelersniveau is gedeeld. `src/prizes.js` beheert de drie kristallen.

De JavaScript-simulaties uit balance.py en niveaus.py draaiden in Node met een vervangende DOM en renderer. Op niveau 4 met hele knopdrukken was de uitslag in één reeks zes keer eerste en drie keer tweede. Zonder sturen driemaal twaalfde. Ook twee reeksen van vijf races met niveau-aanpassing zijn uitgevoerd. Dit zijn steekproeven, pickups en bots maken elke race anders. De terreincontrole op 204.468 punten per stand gaf minimaal 51 cm ruimte op Snel en 57 cm op Mooi.

Herhaal met Node 24 via `node test/grandprix.mjs balans` of zonder argument voor alleen de terreincontrole. De Playwright-runner bevat ook de drie menuvoorbeelden. Lokale Playwright en screenshots ontbreken in deze omgeving. FPS op de tablet is niet gemeten.

## v0.8.1 — Controle vanuit de rijcamera (13 december 2026)

In de gepubliceerde v0.8 zijn de auto, vliegtuigpreview, start en een turbobocht op Circuit Tommy bekeken. Na die controle hebben de heuvels meer reliëf, volgen de boomvoeten de echte terreindriehoeken en komen de boostpluimen uit beide uitlaten. Bij hoge snelheid blijft de camera iets dichter achter de auto. De screenshotrunner neemt nu ook de vliegtuigpreview mee. Beeld en geluid op Tommy's eigen apparaat zijn nog niet beoordeeld.

## v0.8 — Endurance (13 december 2026)

De TT–08 is nu een gesloten endurance-prototype. De drie garagekeuzes bepalen de spoorbreedte, neus en daklijn. Het vliegtuig draagt ook je patroon. Langs de baan staan eiken, berken, sparren en op het eiland palmen. Luister bij het wegrijden naar de schakelmomenten en naar de auto naast je.

### Voor de volgende ontwikkelaar

- `src/car.js` bouwt de vormen uit doorsneden (loft). De koepel, wielkasten, lichtsignatuur, diffuser en turbinebehuizing hebben hun eigen geometrie. Eén geometrieset per chassis, één voor het vliegtuig. De fysieke afmetingen voor botsingen blijven gelijk.
- `assets/forest.png` is een voor dit spel gegenereerde transparante atlas (1254 × 1254, circa 2,45 MB). `src/forest.js` gebruikt twee gekruiste vlakken per boom en instancing per soort. Op Mooi en Super krijgt het bos schaduw. De shader integreert de dichtheid van mist in lokale ellipsoïden langs de weg. Dit is een benadering met dieptetest op het voorvlak. Geen volledige lichtverstrooiing of dynamische occlusie binnen de nevel. Snel slaat deze volumes over.
- `src/gfx.js` voegt twee lichtpanelen toe aan de reflectiekaart. Houd de versie van deze import in alle modules gelijk, anders ontstaan twee renderers.
- `src/audio.js` synthetiseert twee cilinderbanken, zeven virtuele versnellingen, reflecties, rijwind, bandenslip, turbine en de twee dichtstbijzijnde rivalen in stereo met Dopplerverschuiving. Geen opnames. De virtuele versnellingen veranderen de acceleratie niet.
- Test in Node met echte Three.js-geometrie en vervangende DOM, Web Audio en renderer. Autopilot haalde de finish op alle banen, inclusief vliegtuig en terug. Eén steekproef per baan op Mooi gaf 598k–748k driehoeken inclusief instancing, vóór frustum culling en zonder schaduwpass. Test op de Tab A9 blijft nodig voor FPS en geluid. De lokale Chromium-screenshotrunner startte niet.

## v0.7 — TT–08 (13 december 2026)

Tik in de werkplaats op **Bekijk de straaljager**. Je ziet meteen hoe je eigen kleuren op de vleugels staan. Probeer daarna op Circuit Tommy een combo van vijf te halen!

- De menu-camera toont de garage met een verlicht podium. De vrije voorbeeldweergave geeft geen voordeel bij de start.
- De auto heeft nu spiegels, extra ophanging, luchtroosters, een diffuser en ledstrips. In de lucht zie je een aparte romp met cockpit, deltavleugels, dubbele staart en twee pulserende uitlaten.
- Rubber op het asfalt, een bergrug rond Circuit Tommy, hoogbouw bij De Achtbaan en donkere toppen rond Vulkaaneiland.
- Zeven seconden tussen stunts. Een hogere toon beloont elke volgende stap tot ×7. De bestaande boostmelding op de weg telt één keer bij activering, niet elk beeldje. Het record staat in `bestPerTrack[id].combo`. De racefysica, tegenstanders en niveauregels zijn ongemoeid gelaten.

### Voor de volgende ontwikkelaar

`src/car.js` bouwt het gedeelde vliegtuig in aircraft(). displayJet() in `src/main.js` wisselt tussen chassis en vliegtuig. Vanaf 65 meter vervangen we de twaalf wielmeshes van een tegenstander door één mesh. Het menu rendert alleen de garagescène. De horizon kost per circuit één extra draw call in de hoofdpass. Geen externe modellen of extra downloads.

Getest met de echte Three.js-geometrie en gesimuleerde DOM, canvas en renderer in Node. De autopilot bereikte op alle banen de uitslag, inclusief een geforceerde vlucht en terugkeer naar de auto. Geen GPU-meting. De lokale Chromium-start mislukte. Na publicatie zijn het menu, de vliegtuigpreview en de start van Circuit Tommy in de browser bekeken. In 0.7.1 zijn de tweede staartvin, wielnaven, spiegelsteunen en camera bijgesteld. De screenshotserie en de controle op de Galaxy Tab A9 staan nog open. Voor reproductie met Playwright draai je `python3 -m http.server 8123` en in een tweede terminal `python3 test/screenshots.py 0.7`.

## v0.6: straaljagers, echte reclames en Vulkaaneiland (12 december 2026)

Tommy wilde alles echter, reclames langs de weg, een straaljager-upgrade en een derde circuit.

- **Reclameborden:** echte reclames met logo's van verzonnen merken (Turbo Cola, Raket brandstof, Bergse Banden, Zoef Air, Knal Chips, Pixel, Snelle Snacks, Vroem, IJskoud en Tommy Racing). Echte merken mogen we niet namaken
- **Echter circuit:** vanghekken met gaas en palen, en rood-witte bandenstapels in de scherpe bochten
- **Bergop en bergaf:** bergop ga je langzamer, bergaf sneller
- **Straaljager-upgrade:** zwevende, draaiende kristallen verschijnen op willekeurige plekken op de baan. Pak er een en je wordt 10 seconden een halve straaljager: vleugels, staartvinnen, een straalmotor, je zweeft boven de weg en je gaat harder. Met de rode **VUUR**-knop schiet je raketten die op de auto voor je afgaan. Raak = takedown!
- **Tegenstanders kunnen de upgrade ook pakken** en schieten dan ook. Word je geraakt, dan tol je even en verlies je snelheid, maar je ligt er niet uit
- **Derde circuit: Vulkaaneiland** (3,1 km, 2 ronden). Een tropisch eiland in zee met strand en palmbomen. Je rijdt over de kustweg, klimt in haarspeldbochten de vulkaan op, rijdt langs de kraterrand en scheurt dan steil naar beneden terug naar het strand. Uit de krater komt rook en er gloeit lava

| Straaljager! | Vulkaaneiland van boven |
|---|---|
| ![Straaljager](screenshots/v0.6/9-straaljager.png) | ![Eiland](screenshots/v0.6/12-eiland-lucht.png) |

| Start op het strand | Reclames en bandenstapels |
|---|---|
| ![Start](screenshots/v0.6/10-eiland-start.png) | ![Reclames](screenshots/v0.6/11-eiland-vulkaan.png) |

![Kies je circuit](screenshots/v0.6/3-kies-circuit.png)

## v0.5: moeilijkheid die meegroeit (12 december 2026)

*Super* bleek te zwaar voor Tommy's tablet. En winnen moet steeds een beetje lastiger worden.

- **Niveau 1 t/m 10:** win je, dan gaat het niveau omhoog. Eindig je buiten de top 3, dan gaat het omlaag. Op plek 2 of 3 blijft het gelijk. Je ziet het niveau bij *Kies je circuit* en na elke race
- **Tegenstanders rijden even snel als jij:** de snelste tegenstander mikt op jouw snelste ronde op dat circuit. Op niveau 4 rijdt hij een goede gewone ronde van jou, en elk niveau verschilt 2%. Word je sneller, dan worden zij ook sneller. (Eerste race op een circuit, nog zonder record: alleen het niveau telt.)
- **Beeld standaard op *Mooi*** (ook als het op *Super* stond)
- **Beeld past zich vanzelf aan:** hapert het tijdens de race, dan gaat de resolutie omlaag. Hapert het daarna nog steeds, dan zet het spel na de race het beeld zelf een stand lager

In de test (`test/niveaus.py`) klimt een goede speler elk paar races een niveau. Een slordige speler schommelt rond niveau 3 tot 5 tussen winnen en verliezen.

| Kies je circuit (met niveau) | Na de race |
|---|---|
| ![Kiezen](screenshots/v0.5/3-kies-circuit.png) | ![Finish](screenshots/v0.5/8-finish.png) |

![Racen op Mooi](screenshots/v0.5/5-tommy-bocht.png)

## v0.4: Super-beeld en De Achtbaan (12 december 2026)

Papa vond het meer F1GP-niveau dan een spel uit 2026. Daarom een grote grafische stap, plus een tweede circuit.

**Beeld (standaard op *Super*):**
- Echte, natuurkundig berekende lucht met bewegende wolken. Die lucht levert ook het licht en de reflecties
- Glanzende lak met blanke laklaag op de auto's, metalen velgen met spaken, spiegels, luchtinlaten, diffuser en uitlaat
- Echte schaduwen van auto's, tribunes en de startboog
- Filmische kleuren, een gloed rond felle dingen (boost, ringen, achterlichten) en bewegingsonscherpte bij boost
- Asfalt met reliëf, gras met sprietjes, glooiende heuvels in de verte en ronde bomen
- Publiek met benen, armen die zwaaien en juichen, haar of petjes, en wapperende vlaggen
- Startlichten op de startboog die één voor één aangaan
- In het menu kun je het beeld op *Mooi* of *Snel* zetten als het hapert

**Nieuw circuit: De Achtbaan** (2,1 km), gemaakt om fijn op te racen:
- Een acht met een **brug**: halverwege rij je over de weg waar je net onderdoor ging
- Breder (26 m) zodat er meer ruimte is om te beuken
- Lange, flauwe bochten om te driften, glooiende heuvels, en een **chicane** vlak na de start waar het altijd druk is
- 10 boostvakken en 4 turbo-ringen

**Circuit kiezen:** na *RACEN!* kies je het circuit. Elk circuit heeft zijn eigen records.

| Kies je circuit | De brug van De Achtbaan |
|---|---|
| ![Kiezen](screenshots/v0.4/3-kies-circuit.png) | ![Brug](screenshots/v0.4/7-achtbaan-brug.png) |

| Circuit Tommy | De Achtbaan |
|---|---|
| ![Tommy](screenshots/v0.4/5-tommy-bocht.png) | ![Achtbaan](screenshots/v0.4/6-achtbaan-race.png) |

| Start | Garage |
|---|---|
| ![Start](screenshots/v0.4/4-tommy-start.png) | ![Garage](screenshots/v0.4/2-garage.png) |

## v0.3: buiten racen met publiek (12 december 2026)

Tommy won zijn eerste race vrij makkelijk en had een lijstje wensen. Alles zit erin:

- **Meer polygonen:** de auto's zijn opnieuw gebouwd met ronde, gladde vormen in plaats van blokjes, met helm, halo, ophanging en echte banden
- **Overdag in de openlucht:** blauwe lucht, wolken, zon, gras, bomen en bergen. De neon is weg, de vangrails zijn nu reclameborden
- **Publiek op de tribunes:** 4 tribunes vol mensjes die springen, en extra hard als er iets gebeurt
- **Meer tegenstanders:** 7 in plaats van 3 (Bliksem, Raket, Turbo Tijger, Komeet, Storm, Donder, Vlam), en ze zijn sneller. Je start als 5e
- **Driften:** houd een kant lang vast bij hoge snelheid. De auto glijdt met rook achter de banden. Drift je lang genoeg, dan krijg je een *DRIFT BOOST*
- **Tegenstanders uitschakelen:** ram ze opzij tegen de muur of knal er hard op. *TAKEDOWN!*: ze maken een salto en jij krijgt een boost
- **Meer en snellere turbo's:** 9 boostvakken, en 3 gouden turbo-ringen in de lucht die je extra hard vooruit schieten
- **Geluid:** motor die meegaat met je snelheid, piepende banden, boost, botsingen, crash, publiek en een fanfare bij de finish. Uitzetten kan in het menu en bij pauze
- **Moeilijker:** in de test wint een speler die alles goed doet maar net, ongeveer 1 seconde voor de rest

| Start tussen 7 tegenstanders | Takedown bij de tribune |
|---|---|
| ![Start](screenshots/v0.3/3-race.png) | ![Takedown](screenshots/v0.3/4-race-bocht.png) |

| Menu | Garage met de nieuwe auto |
|---|---|
| ![Menu](screenshots/v0.3/1-menu.png) | ![Garage](screenshots/v0.3/2-garage.png) |

## v0.2: Tommy's eigen circuit (12 december 2026)

Tommy tekende zijn circuit met een stift op papier. Die tekening is overgetrokken naar het spel: "Circuit Tommy", ruim 2 km per ronde.

| Tommy's tekening | In het spel |
|---|---|
| ![Tekening](tekeningen/circuit-tommy.jpg) | ![Plattegrond](screenshots/v0.2/0-plattegrond.png) |

- Start op het lange rechte stuk links, rijrichting omhoog (zoals het pijltje)
- De haarspeldbocht linksonder is een klein beetje ruimer gemaakt, anders paste de weg er niet in
- Boostvakken op het rechte stuk na de start, bij het begin van de lange bocht rechts en onderaan rechts
- Nieuw: houd je lang een kant vast, dan gaat het gas vanzelf een beetje terug. Zo haal je ook de scherpe bochten

| Menu | In de bocht |
|---|---|
| ![Menu](screenshots/v0.2/1-menu.png) | ![Bocht](screenshots/v0.2/4-race-bocht.png) |

## v0.1: de eerste race (12 december 2026)

Het begin. Eén circuit (tijdelijk, tot Tommy's eigen tekening erin zit), één racewagen die je zelf samenstelt, en 3 computerauto's.

- Futuristisch neon-circuit met kerbstones, gloeiende muren, start/finish-boog en 3 boostvakken
- Gas gaat vanzelf; sturen met de linker- en rechterkant van het scherm
- Stuurhulp: zonder te sturen draait de auto rustig mee met de bocht; tegen de muur rem je af maar blijf je niet hangen
- 3 ronden, positie (P1 tot P4), rondetijd en records die bewaard blijven
- Garage: 3 vormen (Pijl, Bolide, Beest), 16 kleuren, tweede kleur (of automatisch passend), 5 patronen, neongloed, en *Verras me*
- Computerauto's: Bliksem, Raket en Turbo Tijger. Ze remmen voor bochten en blijven in de buurt, zodat het spannend blijft

| Menu | Garage |
|---|---|
| ![Menu](screenshots/v0.1/1-menu.png) | ![Garage](screenshots/v0.1/2-garage.png) |

| Start | In de bocht |
|---|---|
| ![Race](screenshots/v0.1/3-race.png) | ![Bocht](screenshots/v0.1/4-race-bocht.png) |

![Finish](screenshots/v0.1/5-finish.png)
