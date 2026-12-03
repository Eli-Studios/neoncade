# NEONCADE — Retro Arcade Webapp

Eine Arcade-Webapp im CRT-Look mit vier klassischen Spielen — komplett in Vanilla JavaScript, ohne Build-Step und ohne Assets (alle Grafiken prozedural gezeichnet, alle Sounds per Web Audio API synthetisiert).

## Spiele

- **SNAKE** — beschleunigend, mit Eingabepuffer für schnelle Doppelkurven
- **TETRIS** — 7-Bag-Randomizer, Ghost-Piece, Wall-Kicks, Soft/Hard-Drop, Level-Progression
- **BREAKOUT** — Winkelsteuerung über Trefferposition auf dem Paddle, Level mit härteren Steinen
- **PONG** — gegen eine KI mit absichtlicher Ungenauigkeit (schlagerfähig), eersterauf 7

## Technische Highlights

- **Fixed-Timestep-Game-Loop** (`js/engine.js`): 60-Hz-Logik mit Akkumulator, entkoppelt von `requestAnimationFrame`, inkl. Partikelsystem und Screenshake
- **Prozedurale Chiptune-Musik** (`js/audio.js`): Step-Sequencer mit Lookahead-Scheduling gemäß Web-Audio-Best-Practices; Bass, Lead und Noise-Hats pro Spiel eigener Track; SFX über `OscillatorNode`-Envelopes
- **Einheitlicher Input-Layer** (`js/input.js`): Tastatur (WASD/Pfeile), Gamepad API (`navigator.getGamepads()` mit Edge-Detection) und Touch-D-Pad liefern dieselben Aktionen; Tastenwiederholung als wiederverwendbare Helper-Funktion
- **CRT-Effekte** (`style.css`): Scanlines, Aperture-Grille, Flicker, Vignette, Power-On-Animation — per Konami-Code (↑↑↓↓←→←→BA) abschaltbar
- **Highscores** in `localStorage`, Audio-Auto-Suspend bei Tab-Wechsel, responsiv bis hinunter auf Mobile

## Starten

Da die Scripts klassische (keine ES-Module) sind, genügt ein Doppelklick auf `index.html`. Empfohlen ist dennoch ein statischer Server:

```sh
python3 -m http.server 8000
# → http://localhost:8000
```

## Architektur

```
index.html          Markup: Bezel, Screen-Stack, Touch-Controls
style.css           CRT-Look, Neon-Design, Responsive/Touch
js/util.js          Mathe-Helfer + Canvas-Text-Renderer
js/audio.js         AudioContext, SFX-Rezepte, Song-Sequencer
js/input.js         Tastatur/Gamepad/Touch → Aktionen (up/down/left/right/a/b/start)
js/engine.js        State machine (boot/menu/game/gameover), Loop, Partikel, Highscores
js/games/*.js       Je Spiel: create() → { init, update(dt), render(ctx) }
js/main.js          Boot-Sequenz, Menü, Konami-Code, Mute, Touch-Verkabelung
```

Neues Spiel hinzufügen: Datei in `js/games/` anlegen, `Retro.GAMES.<key> = { name, color, create }` registrieren, Script in `index.html` einbinden — Menü, Musik-Hook und Game-Over-Flow funktionieren automatisch.
