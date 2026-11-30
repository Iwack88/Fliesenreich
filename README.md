# Fliesenreich

Bau-/Management-Spiel mit Tiles. Die Inselgrafik `assets/game-background.jpg` bildet den Bildschirmhintergrund. Die Tiles sind flach und quadratisch mit einem einheitlichen Grasrand; Erde, Wasser und Berge zeigen Gelände in der Mitte. Die übrigen Illustrationen werden zusammen mit den Kartengrafiken in `assets/card-art.svg` gepflegt. Eigene PNGs als `assets/tiles/<id>.png` ablegen (z. B. `wald.png`), um einzelne Tile-Motive zu ersetzen.

## Spielfeld

Das Test-Spielfeld ist 64×64 Felder groß. Spieler und ein zunächst inaktiver Bot starten mit jeweils einem 8×8-Einflussgebiet und einem Rathaus: Blau markiert das eigene Gebiet, Rot das des Bots. Bei neuen Spielen liegt das Spielergebiet in einer Ecke; bestehende Spielstände bleiben unverändert. Das eigene Gebiet enthält zusätzlich einen Wachturm und 12 zufällig verteilte Landschafts-Tiles. Boni zählen für passende Nachbarn einschließlich diagonaler Felder. Der Bot baut und produziert in dieser ersten Testphase nicht; Kämpfe gibt es noch nicht. Der bisherige lokale Spielstand wird einmalig zurückgesetzt.

Mit **🎨 Tile-Besitz** in der Werkzeugleiste lässt sich eine transparente Einfärbung der belegten Tiles einschalten: eigene Tiles blau, Bot-Tiles rot. Banditencamps bleiben neutral. Die Einstellung bleibt im Browser gespeichert.

Im Shop kann das eigene Einflussgebiet für 30 Gold auf 16×16 erweitert werden. Nach der Forschung kann anschließend für 150 Gold auf 32×32 erweitert werden. Bei jeder Erweiterung entstehen im neuen Bereich 36 weitere zufällige Landschafts-Tiles, aber keine Banditencamps. Für jedes Landschafts-Tile beträgt die Chance auf Gras, Erde oder Wasser je 30 %, auf Berge 10 %.

Mit **Neues Spiel** lässt sich nach einer Bestätigung der aktuelle Spielstand zurücksetzen und eine neue Welt erzeugen. Das Raster erscheint automatisch beim Platzieren und Verschieben; mit **▦ Grid** lässt es sich jederzeit ein- und ausblenden. Die Einstellung gilt für die aktuelle Spielsitzung.

Der Deckbutton oben rechts öffnet die Kartenübersicht: Dort kann jede Karte durch Antippen frei ausgewählt werden. Das Deck fasst höchstens sechs Karten einschließlich der gerade ausgewählten Karte. Eine ausgewählte Tile-Karte wird per Drag-and-drop auf ein freies Feld im eigenen Einflussgebiet gezogen oder durch Antippen eines freien Feldes platziert. Alle freien Felder sind unabhängig von der Seltenheit erlaubt. Ein ungültiges Ablegen lässt die Karte zurückspringen; sie kann jederzeit ins Deck zurückgelegt werden. Joker wirken nur im eigenen Gebiet. In der Deckübersicht können einzelne Karten für 10 Gold gelöscht werden (begrenzt durch die Lagerkapazität); Gras, Erde, Wasser, Berge sowie Banditen-Nieten und -camps sind davon ausgenommen. Mit **🎯 Folgen** springt die Kamera nach dem Platzieren automatisch zum Tile; die Option ist standardmäßig aus. Neue Gebäude werden direkt ausgewählt. Ältere Decks mit mehr als sechs Karten bleiben erhalten; neue Käufe und Packöffnungen sind erst wieder mit ausreichend Platz möglich.

Auf Mobilgeräten und im Browser zeigt die obere Leiste nur die Ressourcen und den Banditen-Timer. Häufige Ansichten liegen in einer einklappbaren Icon-Leiste links; der Pfeil öffnet und schließt sie. Raster, Schutz, Shop und neues Spiel sind als kompakte Aktionsleiste unten links angeordnet. Fertige Packs sitzen unten rechts; Herstellungs- und Questübersicht öffnen sich vom rechten Bildschirmrand.

Der **📖 Karten**-Browser im linken Menü zeigt alle Karten des Spiels nach Kategorien (Landschaft, Industrie, Siedlung, Verteidigung, Joker, Gefahren) im Kartenstil des Inventars, jeweils mit genauer Beschreibung, Pack-Vorkommen und Shop-Preis.

Mit **Filter** werden einzelne Tile-Typen oder Rohstoffketten hervorgehoben; andere Tiles werden wie bei einer Tile-Auswahl abgedunkelt. Die Ketten umfassen Forst, Holzfäller und Holzlager; Feld, Windmühle und Kornlager; Haus, Taverne und Goldlager; Werkzeugschmiede und Workshop; Haus und Schule sowie Eisenminen, Eisenschmelzen und Waffenschmieden. Ein aktiver Filter wird am Button markiert und kann mit **✕** daneben sofort ausgeschaltet werden. Beim Platzieren oder Verwenden eines Jokers pausiert die Hervorhebung, damit die Zielfelder sichtbar bleiben; danach erscheint sie wieder. Der Filter gilt nur für die aktuelle Spielsitzung.

Neue Spiele starten zum Testen mit 100 Gold, je 8 Holz und Korn, 30 Werkzeugen sowie sechs Karten: zwei Forste, zwei Felder, ein Holzfäller und eine Windmühle. Landschaftskarten gibt es im Shop sowie mit geringer Chance im Landschafts- und Entdecker-Pack.

## Seltenheit

Alle baubaren Tiles haben zunächst Common als Basis. Beim Erhalt einer Karte wird ihre Seltenheit einmalig ausgelost: Common 70 %, Uncommon 20 %, Rare 8 %, Epic 2 %. Sie bleibt beim Mischen, Ziehen, Platzieren und Speichern erhalten und erscheint im Deck, in der Kartenvorschau und als Ecke unten rechts am Tile: weiß, grün, blau bzw. lila. Joker und Banditen-Nieten werden nicht aufgewertet. Bereits vorhandene Tile-Karten und platzierte Tiles alter Spielstände bleiben Common; bei Verwandlung behält das Tile seine Seltenheit.

Die vier Stufen haben die Stärke 1 bis 4. Sie erhöhen die Leistung von Holzfällern, Windmühlen, Tavernen, Workshops, Eisenschmelzen und Waffenschmieden sowie den Lagerplatz entsprechend. Forste, Felder, Häuser, Eisenminen und Werkzeugschmieden verbessern mit ihrer Seltenheit stattdessen den Ertrag des benachbarten Gebäudes. Der Nachbarschaftsradius bleibt unverändert. Gras, Erde, Wasser und Berge erhalten vorerst keine Funktion. Wachtürme schützen unabhängig von der Seltenheit direkt angrenzende Tiles.

**✨ Spezial-Bauplätze:** Etwa 8 % der freien Felder sind zufällig Spezial-Bauplätze; direkt um den Startbereich liegen keine. Beim Erweitern der Welt kommen im neuen Bereich weitere hinzu. Im Verschiebe-Modus sind sie golden (erreichbar) bzw. gestrichelt markiert; auch freie Plätze für eine Tile-Karte werden golden hervorgehoben. Ein dort platziertes oder dorthin verschobenes Tile steigt eine Seltenheitsstufe auf (Epic bleibt Epic). Danach ist der Bauplatz verbraucht.

**🌾 Fruchtbarer Boden:** Der Fruchtboden-Joker verwandelt ein freies Feld im eigenen Gebiet dauerhaft in fruchtbaren Boden. Eine Windmühle darauf erzeugt 25 % mehr Korn einschließlich Seltenheitsbonus, auch im Notbetrieb und offline. Andere Tiles erhalten keinen Bonus. Der Boden bleibt beim Verschieben, Löschen oder bei Banditenübernahme erhalten; auch ein Spezial-Bauplatz kann zugleich fruchtbar sein. Der Joker ist im Joker-Pack und im zufälligen Karten-Shop erhältlich.

## Verschieben und Tauschen

Tiles lassen sich über **↔ Verschieben** im Tile-Info versetzen, außer Banditencamps, dauerhaft geschützten Tiles, Rathaus und Wachtürmen. Auch direkt oder diagonal an ein Banditencamp angrenzende Tiles sind gesperrt. Neu platzierte oder dorthin bewegte Tiles sind sofort betroffen; verschwindet das Camp, endet seine Sperre. Alternativ startet langes Drücken auf ein Tile (Finger oder Maustaste, ca. 0,5 s) direkt den Verschiebe-Modus; ein kurzer Klick wählt das Tile wie gewohnt aus. Ein Tile kann direkt auf jedes freie Feld im eigenen Einflussgebiet versetzt werden, auch über belegte Felder hinweg. Der Preis ist die Summe aus horizontalem und vertikalem Abstand × Preis pro Feld (Common 10, Uncommon 15, Rare 20, Epic 30 Gold); unbezahlbare Ziele sind ausgegraut. Direkt benachbarte Tiles lassen sich für 50 Gold tauschen (🔁), ausgenommen gesperrte Tiles. Das erste Antippen eines Ziels zeigt die direkte Verbindung, Kosten, Seltenheits-Upgrade und alle Auswirkungen auf die Produktion; erneutes Antippen bestätigt. Die Vorschau warnt vor Banditen und dauerhafter Verstärkung durch einen Turm. Etwa sechs Sekunden lang kann ein Zug mit **↩ Rückgängig** erstattet werden, sofern die beteiligten Tiles nicht gesperrt sind. Ein Feldschutz durch den Schutz-Joker allein sperrt die Bewegung nicht.

## Produktion und Workshops

Das **🏛️ Rathaus** ist das Start-Tile und erzeugt ohne Nachbarn automatisch 1 Gold und 1 Werkzeug pro 10 Sekunden, damit auch bei schlechten Kartenziehungen immer Grundressourcen vorhanden sind. Es wird nicht gezogen, lässt sich nicht als Karte löschen, und der Lösch-/Verwandlungs-Joker verschont das letzte Rathaus. Ein Workshop ist für den Spielstart nicht mehr nötig und nur noch ein zusätzlicher Werkzeug-Produzent.

Forste, Felder, Häuser und Werkzeugschmieden produzieren selbst nichts. Ein Holzfäller braucht mindestens zwei benachbarte Forste, eine Windmühle mindestens zwei benachbarte Felder, eine Taverne mindestens zwei benachbarte Häuser und ein Workshop mindestens zwei benachbarte Werkzeugschmieden; diagonale Nachbarn zählen. Ist ein Gebäude aktiv, erzeugt es alle 10 Sekunden je passendem Nachbarn 2 × seine Stärke, also bei Common 2 (Tavernen: Gold, Workshops: Werkzeuge). Jede Seltenheitsstufe des Nachbarn über Common bringt +1. Mit null oder einem passenden Nachbarn laufen Holzfäller, Windmühlen und Workshops im Notbetrieb mit 25 % der Mindestleistung, also bei Common 1 pro Intervall; Tavernen produzieren dann kein Gold. Auf dem Spielfeld zeigt ⚠ mit Zahl fehlende Zulieferer; Tile-Info und Platzierungsvorschau zeigen Status und Ertragsänderung. Häuser können mehrere Tavernen und zugleich Schulen versorgen. Das Rathaus behält seine unabhängige Grundproduktion. Produktion und Herstellungsaufträge laufen auch bei geschlossenem Spiel anhand der vergangenen Zeit weiter.

Aktive Produktionsketten erhalten einen Außenrahmen in der Farbe ihrer Ressource: Korn/Nahrung gelb, Holz grün, Gold lila, Werkzeuge orange, Forschung hellblau und Eisen hellgrau. Markiert werden Holzfäller mit Forsten, Windmühlen mit Feldern, Workshops mit Werkzeugschmieden, Eisenschmelzen mit Eisenminen und Schulen mit Häusern sowie goldproduzierende Haus-/Tavernen-Gruppen. Gehört ein Haus zu Gold und Forschung, erscheinen beide Rahmen nebeneinander. Mit **🔗 Produktionsketten** in der Werkzeugleiste lassen sich die Rahmen ein- und ausblenden; die Einstellung bleibt im Browser gespeichert. Diagonale Nachbarn zählen; teilen sich Produzenten derselben Ressource einen Zulieferer, bilden sie eine gemeinsame Gruppe. Einzelne Gebäude im Notbetrieb und nicht beteiligte Tiles erhalten keinen Rahmen.

Mit **✅ Produktionsstatus** lassen sich Symbole für produzierende Gebäude einblenden: Grün bedeutet reguläre Produktion, Orange Notbetrieb. Bei vollem Lager oder fehlenden Ressourcen für die Waffenschmiede entfällt das Symbol; diese berücksichtigt auch das Eisen der nächsten Produktionsrunde. Waffenschmieden teilen sich Eisen und Lagerplatz, das Symbol zeigt daher ihre gemeinsame Produktionsmöglichkeit. Das Rathaus wird angezeigt, wenn mindestens eine seiner Ressourcen Platz hat. Die Einstellung bleibt im Browser gespeichert.

Beim Antippen eines Tiles bleiben es und seine direkten Bonus-Partner hervorgehoben; andere Tiles werden deutlich ausgegraut. Die Detailansicht zeigt den aktuellen Ertrag mit Basis und Nachbarschaftsbonus sowie bei Workshops Schmiedestatus und Werkzeugertrag. Gold-Erträge beziehen sich auf die gemeinsamen Paare und zählen nicht doppelt.

**Warehouse** zeigt den Bestand aller Ressourcen (Gold, Holz, Korn, Werkzeuge, Eisen, Waffen und Forschungspunkte). Forschungspunkte haben kein Lagerlimit. Das Grundlimit beträgt 300 Gold sowie je 100 Holz, Korn, Werkzeuge, Eisen und Waffen. Ein Holz-, Korn- oder Goldlager erhöht das Limit der jeweiligen Ressource je nach Seltenheit um 50, 100, 150 oder 200, unabhängig von seiner Position. Lager erhalten selbst keine Nachbarschaftsboni. Wird ein Lager gelöscht, verwandelt oder von Banditen übernommen, verfällt sofort der Bestand über dem neuen Limit; der Verlust wird angezeigt. Bisherige Lagerhallen und Karten werden zu Holzlagern. Vorhandenes Gold über dem neuen Limit bleibt bei der Umstellung erhalten, weitere Produktion wird erst wieder unterhalb des Limits gespeichert.

## Eisen und Waffen

Eine **Eisenschmelze** benötigt mindestens zwei benachbarte **Eisenminen**, auch diagonal. Je Mine produziert sie alle 10 Sekunden 2 Eisen × ihre eigene Seltenheitsstufe; jede Seltenheitsstufe der Mine über Common gibt +1 Eisen. Ohne zwei Minen produziert sie nichts. Eine **Waffenschmiede** verarbeitet pro Tick bis zu einer Waffe je eigener Seltenheitsstufe; jede Waffe verbraucht 5 Eisen aus dem gemeinsamen Lager. Zuerst wird Eisen produziert und eingelagert, danach stellen alle Schmieden gemeinsam Waffen her. Bei Eisenmangel oder vollem Waffenlager wird entsprechend weniger oder nichts verbraucht. Dies gilt auch offline.

Die drei Karten gibt es im Entdecker-Pack und im zufälligen Karten-Shop. Neue Spiele beginnen mit 0 Eisen und Waffen.

Ein kleines Schloss unten links kennzeichnet unbewegliche Tiles: Banditencamps, Rathaus, Wachtürme, verstärkte Tiles und direkte oder diagonale Banditen-Nachbarn. Der Toolbar-Schalter **🔒 Bewegungssperren** blendet diese Symbole rein optisch ein oder aus; die Einstellung bleibt im Browser gespeichert. Verschwindet eine vorübergehende Banditensperre, verschwindet auch das Schloss.

## Forschung

Die **🏫 Schule** gibt es im HumanCity-Pack und im zufälligen Karten-Shop. Mit mindestens einem benachbarten Haus (auch diagonal) erzeugt sie alle 10 Sekunden je Haus 2 Forschungspunkte × Seltenheitsstufe der Schule; jede Seltenheitsstufe des Hauses über Common bringt zusätzlich 1 Punkt. Ohne Haus produziert sie nichts. Häuser können zugleich Tavernen versorgen.

Im Menü **🔬 Forschung** kostet die erste Forschung 100 Punkte und dauert 10 Minuten, auch bei geschlossenem Spiel. Sie schaltet die 32×32-Einflusserweiterung im Shop frei; kaufen lässt sie sich erst nach der 16×16-Erweiterung. Bestand, laufende Forschung und Freischaltung bleiben im Spielstand gespeichert.

Beim Antippen einer Ressource im Warehouse erscheint der Gesamtertrag pro Tick (10 Sekunden), inklusive aller Nachbarschaftsboni und der noch verfügbaren Lagerkapazität. Die Ressourcen oben im Menü öffnen das Warehouse direkt mit der jeweiligen Ressource. Die Übersicht aktualisiert sich während sie geöffnet ist.

Workshops produzieren keine Packs mehr, sondern **🔨 Werkzeuge** (siehe oben; neue Spiele starten mit 30). Unter **Workshop** werden daraus Herstellungsaufträge für Packs gestartet: Landschaft kostet 30 Werkzeuge, 30 Holz und 25 Korn und dauert 4 Minuten, Entdecker 50 Werkzeuge, 55 Holz und 45 Korn (8 Minuten), **HumanCity** 70 Werkzeuge, 75 Holz und 55 Korn (12 Minuten). Das **Joker-Pack** kostet 100 Werkzeuge und 350 Gold und dauert 8 Minuten. Aufträge laufen unabhängig von Anzahl und Seltenheit der Workshops parallel, höchstens 30 gleichzeitig; wer genug hat, startet mehrere (**Max** startet so viele wie bezahlbar). Fertige Packs landen automatisch im **Inventar**. Ihr Inhalt wird beim ersten Öffnungsversuch einmal ausgewürfelt und gespeichert. Reicht der Platz nicht für alle enthaltenen Karten, bleibt das Pack mit demselben Inhalt geschlossen. Der direkte Packverkauf im Shop bleibt deaktiviert, die Einflusserweiterung ist verfügbar.

Die Workshop-Übersicht zeigt Werkzeugbestand, Ertrag und laufende Aufträge, listet alle Workshops mit Schmiedestatus (**Anzeigen** springt zu ihnen auf der Karte) und darunter die Pack-Rezepte. Bereits laufende Aufträge älterer Spielstände wandern in die gemeinsame Warteschlange und behalten ihre Restzeit; Bestandsspiele erhalten einmalig 30 Werkzeuge.

Der 🔨-Reiter rechts öffnet eine Schnellübersicht aller laufenden Herstellungsaufträge mit Pack, Restzeit und Fortschritt. Sie aktualisiert sich automatisch und lässt sich mit dem Reiter wieder schließen.

In der Pack-Auswahl stehen die möglichen Karten mit Symbol, Name und Chance pro Karte. Farbige Kästchen kennzeichnen Karten ohne eigenes Symbol.

Ein Pack-Symbol links unten zeigt die Anzahl fertiger Packs und öffnet das Inventar. Sobald alle geöffnet sind, verschwindet es.

Jedes normale Pack enthält zwei garantierte Karten und höchstens eine dritte Karte: Mit 40 % Chance eine weitere Karte, beim Landschafts- und Entdecker-Pack alternativ mit 10 %, beim HumanCity-Pack mit 15 % eine Banditen-Niete. Das Joker-Pack enthält keine Niete. Die übrige Chance ergibt keine dritte Karte. Gezielte Anschaffungen laufen über den Shop.

- **Landschafts-Pack:** Vor allem Forst und Feld, außerdem Häuser, Lager, Werkzeugschmiede, Joker und mit zusammen ca. 9 % je Karte Gras, Erde, Wasser oder Berge.
- **Entdecker-Pack:** Vor allem Holzfäller und Windmühle, dazu Forst, Feld, Werkzeugschmiede, Workshop, Eisenmine, Eisenschmelze, Waffenschmiede, Lager, Taverne, Joker und Landschaftskarten.
- **HumanCity-Pack:** Häuser, Tavernen, Schulen, Wachtürme, Goldlager sowie Schutz-, Banditenzeit- und Banditen-Schwächungs-Joker. Die genauen Chancen stehen im Workshop-Menü.
- **Joker-Pack:** Alle neun Joker gleich häufig, ohne Banditen-Nieten.

Die Workshop-Übersicht zeigt die Chancen pro Karte. Wenn keine platzierbaren Karten oder Packs vorhanden sind und die benötigten Rohstoffe nicht produziert werden können, bietet das Spiel ein kostenloses Starthilfe-Pack mit Holzfäller, Windmühle und einem Forst oder Feld an.

Der **Karten-Shop** ist dauerhaft offen und bietet sofort vier verschiedene zufällige Karten, inklusive Landschaft, Joker und Banditen-Nieten; Banditencamps sind nicht erhältlich. Alle fünf aktiven Spielminuten wird das Angebot erneuert. Der Preis hängt weiterhin vom Kartentyp ab: regulär 80, 200 oder 400 Gold; mit 25 % Rabatt 60, 150 oder 300 Gold. Die Tile-Seltenheit wird erst beim Kauf ausgelost und verändert den Preis nicht. Jede angebotene Karte kann pro Angebot einmal gekauft werden; dafür muss mindestens ein Deckplatz frei sein. Angebote, Käufe und Restzeit werden gespeichert; bei geschlossenem oder unsichtbarem Spiel pausiert die Shop-Zeit.

## Banditen und Wachtürme

Ein Wachturm ist selbst immer geschützt und unbeweglich. Im Turm-Info aktiviert **🛡️ Schützen · Gratis** den Gebietsschutz und vertreibt dabei Camps auf den acht direkt angrenzenden Feldern, auch diagonal. Die dortigen eigenen Tiles werden kostenlos und dauerhaft verstärkt und unbeweglich; dies gilt auch für später dort platzierte oder dorthin bewegte Tiles. Ihr Schutz bleibt nach Entfernen oder Verwandeln des Turms erhalten. Freie Felder sind nicht geschützt: Dort können Banditencamps entstehen oder sich ausbreiten. Bereits aktive Türme in älteren Spielständen verstärken ihre aktuellen Nachbarn einmalig. Der Radius erscheint beim Antippen und im Verschiebe-Modus orange für inaktive, blau für aktive Türme. Mit **🛡️ Schutz** lassen sich alle Schutzschilde rein optisch ein- und ausblenden; die Schutzwirkung bleibt bestehen. Neue Spiele beginnen ohne Camps; Banditen-Nieten können später weiterhin Camps erzeugen.

Über **🛡️ Verstärken** im Tile-Info lässt sich ein noch nicht dauerhaft geschütztes Tile für **eine Waffe** gegen Banditen schützen. Der Schutz wirkt sofort, lenkt angekündigte Angriffe um und macht das Tile unbeweglich. Er bleibt auch bei einer Verwandlung erhalten; beim Löschen verschwindet er mit dem Tile. Eine Verstärkung auf einem durch einen Joker geschützten Feld ist möglich. Rathaus und Wachturm sind von Anfang an selbst geschützt und unbeweglich, auch in bestehenden Spielständen; aktivierte Türme verstärken Nachbarn weiterhin kostenlos.

Jedes Camp startet mit **3 Aufladungen** und verbraucht alle zehn Minuten aktiver Spielzeit eine, auch wenn es kein Ziel hat. Nach dem dritten Tick verschwindet es, nachdem es gegebenenfalls angegriffen hat. Die Zahl steht am Camp und im Info-Panel; bestehende Camps erhalten bei der Umstellung drei Aufladungen. Jedes vorhandene Camp versucht pro Tick gleichzeitig, ein zufälliges benachbartes ungeschütztes Feld zu übernehmen; auch diagonale Nachbarn zählen. Bei der Zielwahl werden belegte Tiles bevorzugt, ansonsten wird ein freies Feld gewählt. Der Pfeil zeigt das Ziel vorab; beim Antippen des Camps wird das Zielfeld rot hervorgehoben. Wird auf einem freien Zielfeld vor dem Angriff gebaut, wird das neue Tile übernommen, sofern es nicht geschützt ist. Ist kein Ziel verfügbar, erscheint kein Pfeil. Wenn ein Ziel geschützt oder zum Camp wird, wählt das Camp ein neues. Camps greifen nicht gleichzeitig dasselbe Feld an. Auf dem Ziel entsteht ein neues Camp mit drei eigenen Aufladungen, das erst beim nächsten Durchgang selbst angreift. Übernommene Gebäude produzieren nicht mehr. Der gemeinsame Countdown steht oben im Spiel und pausiert, wenn das Spiel geschlossen oder der Tab ausgeblendet ist. Rohstoffproduktion und Herstellungsaufträge laufen weiterhin offline.

Eine Banditen-Niete aus einem Pack oder Shopkauf erscheint sofort auf einem zufälligen ungeschützten freien Feld und belegt keinen Deckplatz. Falls kein solches Feld frei ist, wird ein ungeschütztes Tile übernommen. Gibt es kein geeignetes Feld, bleibt das Pack mit unverändertem Inhalt geschlossen bzw. der Kauf wird nicht berechnet. Nieten aus älteren Spielständen lösen bei Auswahl aus und können bei fehlendem Ziel ins Deck zurückgelegt werden. Wachtürme gibt es im HumanCity-Pack; Waffen sind noch nicht enthalten.

## Joker

Ein neuer Spielstand enthält je einen Lösch- und Verwandlungsjoker; im Entdecker-Pack können beide ebenfalls vorkommen. Löschen entfernt ein angetipptes Tile ohne Rückzahlung. Verwandeln wählt zufällig einen anderen Tile-Typ außer Banditencamps; neue Nachbarschaften wirken auf die zukünftige Produktion. Banditencamps, das letzte Tile und das letzte Rathaus sind vor diesen Jokern geschützt.

Der **Schutz-Joker** schützt ein angetipptes freies oder belegtes Feld dauerhaft vor Banditen, auch wenn dort später ein anderes Tile steht oder ein Wachturm entfernt wird. Er kann auch auf bereits durch einen Wachturm geschützte Felder angewendet werden, nicht aber auf Banditencamps oder bereits dauerhaft geschützte Felder. Der Schild-Schalter blendet die Anzeige ein oder aus. Banditen wählen gegebenenfalls sofort ein anderes Ziel. Ungültige Ziele verbrauchen keinen Joker; Joker können ans Deckende gelegt werden.

Der **Banditenzeit-Joker** wird sofort beim Ziehen verbraucht und setzt den globalen Banditen-Countdown auf zehn Minuten zurück. Bereits angekündigte Ziele bleiben erhalten; ein bereits ausgelöster Angriff wird nicht rückgängig gemacht. Die Kartenvorschau weist auf die sofortige Wirkung hin.

Der **Banditen-Schwächungs-Joker** wird sofort beim Ziehen verbraucht und setzt alle vorhandenen Camps auf eine verbleibende Aufladung. Timer und Ziele ändern sich nicht; später neu entstehende Camps beginnen weiterhin mit drei Aufladungen. Der Joker ist im HumanCity-Pack, im Joker-Pack und im zufälligen Karten-Shop erhältlich.

Der **Shop-Refresh-Joker** wird sofort beim Ziehen verbraucht, erneuert die vier Angebote und setzt den Shop-Timer auf fünf Minuten zurück.

Der **Freizug-Joker** wird sofort beim Ziehen verbraucht und gibt 5 Freizüge. Jeder Zug oder Tausch – egal wie weit – verbraucht dann zuerst einen Freizug statt Gold.

Der **Quest-Joker** schließt beim Ziehen die aktuelle Quest sofort ab und gewährt ihre Belohnung. Anschließend beginnt eine neue Quest. Er ist im Joker-Pack und im zufälligen Karten-Shop erhältlich.

## Quests

Der 📜-Reiter rechts zeigt die eine aktive Quest mit Fortschritt, Restzeit und zufällig ausgewählter Belohnung (30 Gold, Holz, Korn, Werkzeuge oder Forschungspunkte). Aufgaben umfassen unter anderem das Platzieren bestimmter Karten, das Benutzen eines Jokers und das Starten eines Herstellungsauftrags. Bei Aufgaben mit Zulieferern müssen diese bereits beim Platzieren des Gebäudes angrenzen; diagonale Nachbarn zählen. Bestehende Tiles und frühere Aktionen zählen nicht rückwirkend.

Quests laufen 60 Minuten in Echtzeit, auch offline. Nach Abschluss gibt es die Belohnung und sofort eine neue Quest; nach Ablauf wird die verpasste Quest ohne Strafe beim nächsten Öffnen oder während des Spiels ersetzt. Fortschritt und Zeit bleiben gespeichert. Passt eine Belohnung nicht vollständig ins Lager, bleibt der Rest im Quest-Reiter und kann abgeholt werden, sobald Platz frei ist.
