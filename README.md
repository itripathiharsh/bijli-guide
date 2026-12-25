# Bijli Guide

Whole-house wiring planner. Plot size or hand-drawn outline, rooms and sizes in; the app lays the rooms out, everything can be dragged and changed, appliances go in room by room, and it suggests what is missing. Out come electrical points, wire routes, main box and a step-by-step guide.

Run: `node serve.js`, then open http://localhost:5188. Tests: `node --test`. The 3D library is in lib/. Only the Hind font comes from the internet; without it the phone's own font is used.

Two languages: every text is written once in English and once in Hindi, side by side, with `tr("English", "हिन्दी")`. The button at the top switches.

Android app: `node android/build.mjs` makes BijliGuide.apk and version.json (`--debug` for testing). It works offline and uses the internet only to look for updates. It is signed with android/test-key.jks. That file is not in the repository: keep a private copy. Phones accept an update only if it is signed with the same key, and anyone who has the key can make an app that phones accept as an update.

New version, so that phones show "Update available":
1. Raise versionCode and versionName in android/AndroidManifest.xml and write what is new in android/notes.json, in both languages.
2. Run `node --test` and `node android/build.mjs`.
3. `gh release create v1.4 BijliGuide.apk version.json --title "Bijli Guide 1.4"` (the name is v + versionName).

| File | What it does |
|---|---|
| js/core.js | One room: where each point goes and why, wire routes, safety checks, approval |
| js/house.js | The whole house: attached rooms, shared walls and doors, circuits, main box, load, material |
| js/scan.js | What is asked about a photo, and how the answer is checked before anyone sees it |
| js/know.js | For every item: what it is, what to buy, how to fit it, what to check |
| js/photo.js | Shrinks and straightens wall photos, adds the measuring grid |
| js/draw.js | Floor plan and flat wall drawings |
| js/scene.js, js/models.js | 3D house and room (three.js 0.170.0) |
| js/store.js | Saves in this browser only |
| js/shape.js | Plot outline: ready shapes, dragging corners, turning a finger line into clean corners |
| js/layout.js | Fits the wanted rooms into the plot, adds doors and windows |
| js/advise.js | Which appliances to ask about, where they go, what is missing |
| js/pipe.js, js/board.js | Conduit sizes and what shares a conduit; the switch map of every board |
| js/bill.js | Buying list, labour and quotation. Rates are always entered by the electrician |
| js/site.js | Slab check, site changes, meter readings, joining the work of several phones |
| js/desk.js | The pages for these, and the sheets for printing or PDF |
| js/lamps.js, js/need.js, js/water.js, js/pin.js | Lights and fans, house checklist, water pipes, supervisor PIN |
| js/make.js | The six steps of making a new house |
| js/app.js | Other screens and dragging |
| js/lang.js | The two languages |
| js/update.js, android/.../Update.java | "Update available" window, download and install |
| sw.js, manifest.webmanifest | Installable, offline web app |
| android/ | The Android app around the same files |

How it decides:
- Switch board: handle side of the door, round the corner if there is no space. A bathroom's board goes outside its door.
- Points never sit on a door, window, furniture or damp patch, nor back to back with a box in the next room, and stay 60 cm from shower, sink and hob.
- Wires run only straight up/down or across, near the ceiling, never through a door or window, and pass from room to room through shared walls.
- AC, geyser, fridge, washing machine and 16A sockets get their own line from the main box.
- Photos: corners first, then items read off a grid. Nothing enters the plan until a person ticks it.
- A tick counts only for the spot and wire it was done with. Any change cancels the owner's yes.

NOT verified against IS 732 or any local code: starting heights, wire sizes, MCB ratings (STD in core.js), and wire capacity, load shares and circuit limits (CAP, SHARE, LIMIT in house.js), and wires per conduit (pipe.js). A qualified electrician must approve each value in the app.
