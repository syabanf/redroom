# Redroom

Interior design studio that prices the design while you draw it. Import a floor plan (PDF, DXF, GLB or a photo), set its scale, check the detected walls, furnish the rooms in 2D or 3D, and the estimate, quotation, purchase list and cutting list follow.

## Run

```bash
pnpm install
pnpm dev      # http://localhost:5173
pnpm check    # typecheck, lint, tests
```

Or with Docker, which builds the app and serves it through nginx:

```bash
docker compose up -d --build    # http://localhost:8098
```

Set `REDROOM_PORT` to use another port. There is no server or database: each browser keeps its own data in IndexedDB, per address and port, so the Docker address starts with the sample projects. VR needs HTTPS or `localhost`.

The app opens with four sample projects. Settings has a button that restores them.

## Language

The app is in English. Amounts are in rupiah and show a comma for thousands; typed amounts may use a dot or a comma. CSV files keep semicolons and decimal commas for Excel on Indonesian settings. `infrastructure/local/toEnglish.ts` translates sample data that an older Indonesian version stored in the browser. It runs once and leaves typed text alone.

## Structure

`src/lib → domain → application → infrastructure / presentation → app`. Imports point inward only, and `src/architecture.test.ts` checks it.

- `domain/`: geometry, rooms, wall detection, DXF, sections through 3D models, cabinets with nesting, estimate, revisions, master data and CSV import rules. No React.
- `application/`: ports and use cases.
- `infrastructure/local/`: IndexedDB storage, sample data, readers for pictures, PDF, DXF and GLB.
- `presentation/`: pages, the 2D canvas, the three.js scene.

## Menu, lists and guide

- `presentation/layouts/nav.ts` holds every menu with its submenu. The side rail, the top bar, the phone sheet and the ⌘K search read it.
- `domain/lists.ts` holds the choices in the forms: property types, styles, client types, job roles, skills, trades and payment methods. Renaming one updates the records that use it, and a choice in use can't be deleted.
- `presentation/features/guide/content.ts` holds the how-to text for `/guide` and the question mark on each page. A new page needs a section there, and a label in “curly quotes” has to match a button in the code. `content.test.ts` checks both.

## Modeling in 3D

- `domain/blocks.ts` holds the shapes: an outline with holes, pulled up to a height. It also does push/pull, offset, move, copy, turn, resize, snapping and the typed sizes, without three.js. Shapes sit in `Floor.blocks` and dimensions in `Floor.measurements`.
- `presentation/three/Modeler.tsx` turns clicks into those edits. While a step runs it previews on a draft floor, and the last click commits one undoable step.
- The estimate, BIM model, IFC, DXF, working drawings, changelog and walk mode all read `Floor.blocks`. A flat face, with height 0, only shows in the studio, on plans and in the DXF.
- `LineStyle.tsx` draws the hidden line and wireframe styles, `SectionCut.tsx` the cut, `writeModel.ts` the GLB, OBJ and STL files.

## Import

- **Plans:** open the project and click Import plan, or add the file in the new-project wizard. A PDF asks for the page, a GLB asks for the cutting height. DXF and GLB bring their own scale. DWG, SKP and RVT need an export to DXF, PDF or GLB first.
- **CSV:** clients, employees, suppliers, paint colours and furniture. Master data > Import CSV has a template for each. A known name is updated, a new one added.

## MEP and drawings

- The studio's MEP panel places fixtures and draws or auto-routes water, waste, power, lighting, AC and sprinkler lines. `domain/mep.ts` sizes pipes, cables and breakers with first-pass rules; an MEP engineer has to check them before work starts.
- `/projects/:id/drawings` prints A3 sheets at a standard scale and exports DXF. `?rev=` picks a revision, `?sheet=all` prints the full set as one PDF.

## Versions and renders

- `/projects/:id/versions` compares any two versions: plans side by side, design changes and price changes. Restoring a revision first saves unsaved work as a new revision.
- `/projects/:id/render` path-traces the 3D model on the graphics card and saves the picture to the project. It needs a browser with WebGPU; the quick quality level works without it. `three-gpu-pathtracer` calls its WebGPU part unstable, so its version and `three-mesh-bvh` are pinned.

## BIM

`domain/bim.ts` turns a design into building elements with a type, a level, quantities and solid geometry. The workspace at `/projects/:id/bim` shows that one list as plans with grid lines, 3D views, sections, elevations and schedules, up to four at a time. `domain/clash.ts` compares the solids: overlapping furniture, pipes of different systems that touch, furniture in a door swing, and pipes that need a sleeve. `domain/ifcWrite.ts` exports IFC4 with levels, spaces, openings, MEP systems and quantities. Ids stay the same between exports.

Check an export with IfcOpenShell: `python -m ifcopenshell.validate --rules file.ifc` (needs `pip install ifcopenshell pytest`).

Not modelled: roof, columns, beams, stairs, pipe slope and fittings. IFC and RVT import are not built.

## Layers, changelog and staff

`domain/layers.ts` lists every layer. The studio, the BIM workspace, the version comparison and the render page read it. The studio and the BIM workspace share one hidden list per project, stored in localStorage.

`domain/changelog.ts` merges logged edits with revisions, client decisions and renders. Autosaves within 30 minutes share one entry. Entries carry the name of the signed-in account.

## Login, landing and 3D quality

- `/welcome` is the public page. `/login` is a quick login: one click on a name, no password. `domain/access.ts` decides what the owner, designers and clients see. It hides pages and does not protect the data.
- The house on `/welcome` plays rendered frames from `public/landing/fly` and `orbit`. The room is a stereo panorama (`room-left`, `room-right`); `features/landing/room.ts` lists what a visitor can click in it.
- In the studio's Walk mode and on the client's review page, a click on an item, wall, floor or ceiling shows its material, size and price (`domain/detail.ts`). The VR button starts a WebXR session, which needs https or localhost.
- `presentation/three/quality.ts` times a test picture on first use, and `domain/device.ts` turns the result into Light, Standard or High. A walk below 22 frames per second lowers the tier by one. Settings and the studio have a manual choice.

## Contracts and invoices

- A project holds several contracts. Each has milestones, and terms that become billable when their milestone is done. `domain/finance.ts` holds the rules.
- `/portal/:clientId` is the client's view. It opens only in the browser that holds the data.

Plan coordinates are millimetres with y pointing down. Projects live in the browser that made them. A shared backend needs new adapters for the ports in `application/ports.ts`.
