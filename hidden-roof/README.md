# HIDDEN ROOF Workshop

A clean-room, editable web reconstruction workspace maintained under JVR.

**Live app:** https://javer-jvr.github.io/hidden-roof/  
**Project source:** https://github.com/JaVeR-JVR/JaVeR-JVR.github.io/tree/main/hidden-roof

## Current alpha

This is an original implementation, not an unmodified copy of the original game's production client. It provides:

- A live Three.js rooftop blockout viewport.
- Orbit, pan, and zoom camera controls.
- Placeable walls, blocks, ventilation, ducts, ladders, signs, railings, and tanks.
- Object selection, position/rotation editing, variant and blockout-material selection, and deletion.
- Grid snapping and wireframe view.
- Import of workshop project JSON and the recovered level-data JSON shape.
- Export of workshop project JSON (`.hrmap.json`) and a separate level-data JSON shape.
- Browser-local project persistence.

## Controls

- Drag: orbit the camera.
- Scroll: zoom.
- V: select.
- 1–7: switch place tools.
- F: focus scene.
- Delete / Backspace: delete selected object.
- Cmd/Ctrl+S: save locally.

Choose a placement tool, then click the rooftop. Select an object to edit its transform in the inspector.

## File formats

### Workshop project

`*.hrmap.json` stores the editor's own project envelope:

- `format: "hidden-roof-workshop"`
- editor version and map name
- spawn transform
- object IDs, positions, rotations, variants, and blockout material choices

### Level-data JSON

`*.level-data.json` exports the top-level fields and prop records matching the client-side data shape recovered during static analysis. This has **not yet been verified as directly importable by the production game**; a downloadable/importable production level-file container was not identified in the captured client.

Original production assets, original client bundles, and the private authorization record are not included in this public app.

## Not implemented yet

- Multiplayer rooms, signaling, host authority, and synchronized map operations.
- Full original rooftop geometry, art direction, textures, lighting, and prop construction.
- Production paint atlas, paint persistence, and brush simulation.
- Import/export round-trip validation against a real production level file.
- Mobile/touch editing.

The network tab is intentionally marked as work in progress; it does not pretend to connect to a live multiplayer service.

## Roadmap

1. Finish the local editor foundation and validate file round-trips.
2. Reconstruct the environment from the private source/asset inventory using separately stored project files.
3. Add paintable-surface metadata and paint preview.
4. Build a multiplayer signaling/room service and synchronized edit-operation protocol.
5. Add collaborative map upload, versioning, and sharing controls.
