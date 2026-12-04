# Sonora · der Tisch, der mitklingt (Arbeitstitel, seit 04.12.2026)

Eigenständige Web-App, nur Klang: Die Spielleitung erzählt, Sonora hört Stichworte und spielt Teppiche und Effekte. Dazu Soundboard und eigene Klänge pro Taste. **Kein Server, kein Konto, keine KI, keine Kosten.** Trittstein zu Tabula Gala (KI-Moderator).

| | Sonora | GMSB (im Spiel) | Tabula Gala |
|---|---|---|---|
| Läuft | als Website, per Link | auf dem Spiel-Server (`/gm/<Code>`) | auf dem Spiel-Server |
| Klang auf Zuruf + Soundboard | ja | ja | Moderator steuert den Klang |
| Handys, Würfel, Loot, Mitschnitt | nein | optional | ja |

Gemeinsamer Code: `public/js/soundcore.js` (Soundboard, Stichworte, eigene Klänge, Zuhören), `audio.js`, `cues.js`, `voice.js`. Sonora-eigen: `sonora/index.html`, `sonora/sonora.js`.

## Bauen und lokal ansehen

```
npm run build:sonora          # → dist/sonora
cd dist/sonora && python3 -m http.server 8099   # → http://localhost:8099
```

## Veröffentlichen (kostenlos: Cloudflare Pages)

1. Cloudflare-Konto (kostenlos) → Workers & Pages → Pages → mit GitHub verbinden → Repo `joe-lionheart/Tabula-Gala`.
2. Build-Befehl: `npm run build:sonora` · Ausgabeordner: `dist/sonora` · Node-Version 22.
3. Ergebnis: `https://<projektname>.pages.dev`. Jeder Push auf `main` baut neu.
4. Eigene Domain später: in Cloudflare Pages → „Custom domains“ eintragen, beim Domain-Anbieter den angezeigten CNAME-Eintrag setzen.

Vor einer öffentlichen Domain: Impressum und Datenschutzhinweis (Spracherkennung läuft in Chrome über Google-Server) ergänzen. Braucht Uls Angaben.

## Offen

- Fehlende Klänge (Stimmengewirr, Schmiede, Morgengrauen, Wald, ca. 19 Effekte): `docs/KLAENGE.md`.
- Name ist Arbeitstitel; Markenrecherche vor Domainkauf.
