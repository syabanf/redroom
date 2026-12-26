import { canOpen, type Account } from '@/domain/access'
import type { GuideGroup } from './groups'

export type GuideBlock =
  | { kind: 'steps'; items: readonly (readonly [title: string, text: string])[] }
  | { kind: 'facts'; items: readonly (readonly [term: string, text: string])[] }
  | { kind: 'note'; text: string }

export interface GuideSection {
  id: string
  group: GuideGroup
  title: string
  summary: string
  /** Pages this section explains. `:id` stands for any part. The first one decides who may read it. */
  routes: readonly string[]
  /** Where the button under the section goes. */
  open?: { to: string; label: string }
  /** A picture from public/landing. */
  image?: string
  blocks: readonly GuideBlock[]
}

/** The names between curly quotes are labels on screen. `content.test.ts` looks each one up in the code. */
export const GUIDE: readonly GuideSection[] = [
  {
    id: 'first-steps', group: 'start', title: 'Your first project in seven steps', summary: 'From an empty studio to a signed design and a paid invoice.', routes: ['/guide'], open: { to: '/projects/new', label: 'New project' },
    blocks: [
      { kind: 'steps', items: [
        ['Create the project', 'Click “New project” at the top right and answer the six steps of the wizard.'],
        ['Set the plan', 'Import the floor plan and give it a scale, or draw the walls yourself in the studio.'],
        ['Design the rooms', 'Place furniture, choose materials and watch the estimate at the bottom of the studio.'],
        ['Save a revision', 'Click “Save revision” in the studio. It locks the design and the price.'],
        ['Ask for approval', 'On the project page click “Send to client”. The client approves or asks for changes on their own page.'],
        ['Make the contract', 'The owner adds a contract with milestones and payment terms.'],
        ['Invoice and collect', 'Tick a finished milestone, issue its invoice and record the payment.'],
      ] },
      { kind: 'note', text: 'Everything you enter stays in this browser. Another laptop, or another browser on this laptop, does not show it.' },
    ],
  },
  {
    id: 'home', group: 'start', title: 'Read the home page', summary: 'What needs a follow-up today, and how the year is going.', routes: ['/'], open: { to: '/', label: 'Open home' }, image: 'app-home',
    blocks: [
      { kind: 'steps', items: [
        ['Start with “To do”', 'It lists revisions without an answer and projects without a plan. The owner also sees late invoices and milestones. Click a line to open what it is about.'],
        ['Check the dates', '“Milestones in the next 45 days” shows what the team has to finish soon. Late ones are red.'],
        ['Filter by type of work', 'Choose Interior design, Architecture, Plumbing or Electrical above the numbers, or in the submenu under Home.'],
        ['Open the numbers', 'Click a tile, a bar or a row to see the projects and invoices behind it.'],
      ] },
      { kind: 'facts', items: [
        ['Search', 'Press ⌘K, or Ctrl K on Windows, to jump to a project, a client or any menu.'],
        ['Help', 'The question mark at the top right explains the page that is open.'],
        ['Accounts', 'Click your name to use “Switch account”. The owner sees every menu, the design team sees projects and the catalog, and a client sees only their portal.'],
      ] },
    ],
  },
  {
    id: 'project-list', group: 'projects', title: 'Find and create projects', summary: 'The project list and the wizard for a new one.', routes: ['/projects', '/projects/new'], open: { to: '/projects', label: 'Open projects' },
    blocks: [
      { kind: 'steps', items: [
        ['Find a project', 'Search by name, client or location, then filter by stage or type of work.'],
        ['Start the wizard', 'Click “New project”. Choose the type of work first: the studio opens with the matching tools.'],
        ['Name the client', 'Pick a client from the list or type a new name. A new name joins the master data.'],
        ['Fill in the brief', 'Set the property type, the style, the room needs and the target budget including VAT.'],
        ['Add the plan', 'Drop a file, or choose “Continue without a plan” and import one later.'],
        ['Pick the team', 'People who take this type of work come first. The owner can also tick “Prepare a draft contract”.'],
      ] },
      { kind: 'facts', items: [
        ['Brief', 'No design yet.'],
        ['Design', 'The team is working and has sent nothing to the client.'],
        ['Waiting for client', 'A revision was sent and has no answer.'],
        ['Needs revision', 'The client asked for changes.'],
        ['Approved', 'The client approved the latest revision.'],
      ] },
    ],
  },
  {
    id: 'project-page', group: 'projects', title: 'Manage one project', summary: 'Brief, team, contracts, revisions and history of a project.', routes: ['/projects/:id', '/projects/:id/quotation/:id'], open: { to: '/projects', label: 'Choose a project' },
    blocks: [
      { kind: 'steps', items: [
        ['Open the tools', 'The buttons at the top lead to “Import plan”, “BIM model”, “Working drawings”, the 3D render, the estimate and the studio. The same pages are in the submenu under Projects.'],
        ['Change the brief', 'Click “Edit”, change the fields and choose “Save brief”. The changelog notes what changed.'],
        ['Set the team', 'Click “Manage” beside the team, tick the people and choose “Save team”.'],
        ['Send a revision', 'Click “Send to client” on a saved revision. “Client page” shows what the client sees.'],
        ['Print the offer', 'Open “Quotation” on a revision, then “Print or save PDF”.'],
      ] },
      { kind: 'note', text: '“Delete project” removes the project with its revisions. It can’t be undone.' },
    ],
  },
  {
    id: 'import-plan', group: 'projects', title: 'Import a floor plan', summary: 'Turn a PDF, picture, DXF or 3D model into walls.', routes: ['/projects/:id'],
    blocks: [
      { kind: 'steps', items: [
        ['Choose the file', 'Click “Import plan” on the project page and drop a JPG, PNG, WebP, PDF, DXF or GLB. A PDF asks for the page, a GLB for the height of the cut.'],
        ['Place it', 'Choose the floor in “Place on floor” and click “Place and open studio”.'],
        ['Set the scale', 'In the studio open “Floor plan”, click “Calibrate scale” and mark two points of a known length. Type the real length and click “Apply scale”. DXF and GLB files bring their own scale.'],
        ['Read the walls', 'Click “Read walls from plan”. Drop the proposals that are wrong, then click “Apply”.'],
      ] },
      { kind: 'note', text: 'DWG, SKP and RVT files only open in their own programs. Export them to DXF, PDF or GLB first.' },
    ],
  },
  {
    id: 'studio', group: 'design', title: 'Design in the studio', summary: 'Walls, rooms, furniture and materials, with the price beside them.', routes: ['/projects/:id/studio'], open: { to: '/projects', label: 'Choose a project' }, image: 'app-studio',
    blocks: [
      { kind: 'steps', items: [
        ['Draw walls', 'Choose “Wall”, click the corners and end with “Finish line”. A closed line becomes a room.'],
        ['Add openings', 'Choose “Door” or “Window” and click a wall. Set the size in the panel on the right.'],
        ['Name the rooms', 'Open “Rooms”, choose one and set its name, ceiling height, floor, wall and ceiling materials.'],
        ['Place furniture', 'Open “Furniture” and drag an item onto the plan, or click it. Drag to move it, or type the position in the panel.'],
        ['Build custom furniture', 'Open “Custom” for wardrobes and kitchens. “Create from a style” asks a few questions and proposes three versions.'],
        ['Look around', 'Switch between 2D, 3D and “Walk” at the top. In “Walk”, click an item or a wall to see its material and price.'],
        ['Lock the result', 'Click “Save revision” when the design is ready for the client. Drafts save by themselves.'],
      ] },
      { kind: 'facts', items: [
        ['Tools', 'On the plan, V selects, W draws walls, D adds a door, J adds a window and M measures.'],
        ['Selected item', 'R turns it a quarter, Shift R by 15 degrees, and Delete removes it.'],
        ['Undo', '⌘Z or Ctrl Z goes back a step. Add Shift to go forward.'],
        ['Walk', 'Drag to look around, W A S D or the arrow keys to move. A VR headset adds a VR button.'],
        ['Layers', 'Hide what you don’t need, such as dimensions or pipes. The BIM model hides the same layers.'],
      ] },
    ],
  },
  {
    id: 'modeling', group: 'design', title: 'Draw and edit in 3D', summary: 'Shapes, exact sizes, section cuts and views, with tools that work like SketchUp.', routes: ['/projects/:id/studio'], open: { to: '/projects', label: 'Choose a project' },
    blocks: [
      { kind: 'steps', items: [
        ['Open the 3D view', 'Choose “3D” at the top. The tools sit on the left of the model. Drag turns the camera, also while a tool is active.'],
        ['Draw a face', 'Choose “Rectangle”, click a corner and type 1200x600, then press Enter. “Circle” takes a radius, and “Line” draws any outline you close.'],
        ['Pull it up', 'Choose “Push/Pull”, click the face, move and type the height. It also moves walls sideways, and the top of a wall sets the ceiling height.'],
        ['Cut into it', 'Draw a face on top of a shape and push it down. All the way through makes a hole, halfway makes a recess. “Offset” draws that face at a fixed distance from the edge.'],
        ['Move and copy', 'Choose “Move” or “Rotate” and click a shape or furniture. Alt leaves a copy behind. After a copy, type x4 for four in a row or /4 to divide the distance.'],
        ['Measure and paint', '“Tape measure” leaves a dimension in the model. “Paint” puts a catalog material on a shape, wall, floor or ceiling.'],
        ['Set size and price', 'Go back to “Select” and click the shape. The panel holds its size, position, finish and “Price of the body”. Both prices join the estimate.'],
      ] },
      { kind: 'facts', items: [
        ['Shortcuts', 'V select, L line, R rectangle, C circle, P push/pull, F offset, M move, Q rotate, T tape measure, B paint, E eraser. Escape stops the running step.'],
        ['Exact sizes', 'Type while a step runs: 3000, 2.5 m or 40 cm. Without a unit it is millimeters.'],
        ['Snapping', 'The pointer jumps to corners, middles and centers. Near an axis it turns red, green or blue. The right, left and up arrow keys lock those axes.'],
        ['Several shapes', 'Hold Shift while clicking, then “Group” them so they stay together.'],
        ['View', '“View” switches between perspective and parallel, shaded, “Hidden line” and “Wireframe”, looks from a side, and adds a section cut.'],
        ['Export', 'GLB keeps the materials, OBJ holds shapes for 3ds Max and Rhino, and STL is for 3D printing and CNC.'],
      ] },
      { kind: 'note', text: 'Shapes are outlines with a height. Curved surfaces, sloped faces and roofs need SketchUp or Blender: export a GLB and continue there.' },
    ],
  },
  {
    id: 'mep', group: 'design', title: 'Plan water, power and AC', summary: 'Points, lines and first sizes for plumbing and electrical work.', routes: ['/projects/:id/studio'],
    blocks: [
      { kind: 'steps', items: [
        ['Open “MEP”', 'Choose Plumbing, Electrical, HVAC or Sprinkler.'],
        ['Place the source first', 'Water needs a tank or meter, waste a stack, power an electrical panel and AC an outdoor unit.'],
        ['Add the points', 'Click “Take from furniture” to use the sinks, toilets and lamps you already placed, then add the rest by hand.'],
        ['Connect them', 'Click “Connect automatically”, or draw a line yourself under “Lines”.'],
        ['Read the result', 'Lamps and outlets are split into circuits with a breaker, and the panel suggests the PLN supply.'],
      ] },
      { kind: 'note', text: 'Redroom sizes pipes, cables and breakers with first-pass rules. An MEP engineer has to check them before work starts.' },
    ],
  },
  {
    id: 'render', group: 'design', title: 'Make a 3D render', summary: 'A realistic picture from outside or inside a room.', routes: ['/projects/:id/render'], open: { to: '/projects', label: 'Choose a project' },
    blocks: [
      { kind: 'steps', items: [
        ['Set the camera', 'Choose “From outside” or “Inside”, then drag to turn and scroll to get closer.'],
        ['Choose light and size', 'Set day, evening or night, the picture size and the quality. More samples take longer.'],
        ['Start', 'Click “Start render” and keep the page open until it is done. The picture is saved to the project.'],
        ['Use it', 'Clients see the pictures on their page, and “Use in working drawings” adds them to the printed set.'],
      ] },
    ],
  },
  {
    id: 'bim', group: 'design', title: 'Check the BIM model', summary: 'Plans, sections, elevations and schedules from one model.', routes: ['/projects/:id/bim'], open: { to: '/projects', label: 'Choose a project' }, image: 'app-bim',
    blocks: [
      { kind: 'steps', items: [
        ['Open views', 'Pick a view on the left. “Drawing set” and “3D set” open several at once.'],
        ['Select a part', 'Click it in any view. The other views highlight it and “Properties” shows its size and quantities.'],
        ['Find clashes', 'Open “Clash check” for pipes that touch, furniture in a door swing and pipes that need a sleeve. “Fix in studio” takes you there.'],
        ['Hand it over', '“Export IFC” makes a file for Revit, ArchiCAD or Navisworks.'],
      ] },
    ],
  },
  {
    id: 'estimate', group: 'documents', title: 'Read the estimate', summary: 'Quantities and prices that follow the design.', routes: ['/projects/:id/budget'], open: { to: '/projects', label: 'Choose a project' }, image: 'app-budget',
    blocks: [
      { kind: 'steps', items: [
        ['Check the lines', '“Details” lists each piece of work with its quantity and price. Search or filter by group.'],
        ['Order', '“Shopping list” groups the items by supplier with their lead time. Download it as CSV.'],
        ['Cut the boards', '“Production” lays the custom furniture out on sheets and lists every part.'],
        ['Set the percentages', 'The owner changes overhead, margin and VAT of this project here.'],
      ] },
      { kind: 'facts', items: [
        ['Where prices come from', 'The catalog. A new price applies at once, except in saved revisions.'],
        ['Change order', 'After an approval, the page lists what changed since then and what it costs.'],
      ] },
    ],
  },
  {
    id: 'drawings', group: 'documents', title: 'Print working drawings', summary: 'A3 sheets with dimensions, for the site and the workshop.', routes: ['/projects/:id/drawings'], open: { to: '/projects', label: 'Choose a project' }, image: 'app-drawings',
    blocks: [
      { kind: 'steps', items: [
        ['Choose the version', 'Print a saved revision for the site. The current design still changes.'],
        ['Choose the sheet', 'One sheet, or “Full set” for all of them.'],
        ['Print', 'Click the PDF button and print on A3 at 100%, so the scale is right.'],
        ['Share the lines', '“DXF” opens in AutoCAD and similar programs.'],
      ] },
    ],
  },
  {
    id: 'versions', group: 'documents', title: 'Compare versions', summary: 'What changed between two revisions, and who changed it.', routes: ['/projects/:id/versions'], open: { to: '/projects', label: 'Choose a project' },
    blocks: [
      { kind: 'steps', items: [
        ['Compare', 'Choose two versions. The plans stand side by side, with the design and price changes below.'],
        ['Go back', '“Restore” brings an old revision back. Redroom first saves unsaved work as a new revision.'],
        ['Read the history', '“Changelog” lists every edit, decision and render with its date and author.'],
      ] },
    ],
  },
  {
    id: 'client-page', group: 'clients', title: 'Client portal and approval', summary: 'What a client sees, and how they answer.', routes: ['/portal/:id', '/review/:id/:id'], open: { to: '/master', label: 'Open clients' }, image: 'app-portal',
    blocks: [
      { kind: 'steps', items: [
        ['Look at the design', 'Click “View 3D design”. Turn the model, or choose “Walk inside” and click an item to see its material and price.'],
        ['Answer', 'Type your name, then choose “Approve” or “Request changes” and write what should be different.'],
        ['Read the invoices', 'Click “View” to open an invoice and print it.'],
        ['Report a payment', 'Click “I have paid” and write the bank, date and sender. The studio checks it and records the payment.'],
      ] },
      { kind: 'note', text: 'The portal shows only the designs and invoices that the studio has sent.' },
    ],
  },
  {
    id: 'finance', group: 'money', title: 'Follow the income', summary: 'Money received, money still open, and what to invoice next.', routes: ['/finance'], open: { to: '/finance', label: 'Open finance' }, image: 'app-finance',
    blocks: [
      { kind: 'steps', items: [
        ['Read “Income”', 'Choose a year, click a month to see its payments, and download them as CSV.'],
        ['Chase late bills', 'Open “Overdue invoices” in the submenu.'],
        ['Check reported payments', 'The filter “Client says they paid” lists invoices that wait for your check.'],
      ] },
    ],
  },
  {
    id: 'contracts', group: 'money', title: 'Contracts, invoices and payments', summary: 'One project can hold several contracts, each with its own terms.', routes: ['/contracts/:id', '/invoices/:id'], open: { to: '/finance?tab=contracts', label: 'Open contracts' },
    blocks: [
      { kind: 'steps', items: [
        ['Create the contract', 'Click “Contract” on the project or finance page. Add milestones, then payment terms that add up to 100%.'],
        ['Activate it', 'Click “Activate” once the client has signed. A draft can’t be invoiced.'],
        ['Finish a milestone', 'Tick it on the contract page. The terms tied to it can now be invoiced.'],
        ['Issue the invoice', 'Click “Issue invoice” on the term. The due date follows the contract.'],
        ['Record the payment', 'Open the invoice and click “Record payment”. A part payment is fine.'],
      ] },
      { kind: 'note', text: 'After the first invoice, the value, project and terms of a contract are locked. Use “Cancel invoice” to open them again.' },
    ],
  },
  {
    id: 'catalog', group: 'data', title: 'Keep the catalog', summary: 'Furniture, custom furniture, paint colors and materials with their prices.', routes: ['/catalog'], open: { to: '/catalog', label: 'Open catalog' }, image: 'app-catalog',
    blocks: [
      { kind: 'steps', items: [
        ['Add', 'Open the right tab and click “Add item”, “Custom furniture”, “Add color” or “Add material”.'],
        ['Change', 'Click an item, change its price, supplier or lead time, and save.'],
        ['Attach a 3D model', 'Choose a GLB file in the item form. Its size is read from the model.'],
        ['Set workshop prices', 'On the custom furniture tab, “Workshop prices” holds the board, hardware and wage prices.'],
        ['Delete', 'The button is at the bottom of the form. An item that a design or revision uses can’t be deleted.'],
      ] },
    ],
  },
  {
    id: 'master-records', group: 'data', title: 'Clients, employees and suppliers', summary: 'Add, change and delete the people and companies you work with.', routes: ['/master'], open: { to: '/master', label: 'Open master data' },
    blocks: [
      { kind: 'steps', items: [
        ['Add', 'Choose a tab and click the red button. Only the name is required.'],
        ['Change', 'Click a row or its pencil. A new name also applies in projects and the catalog. Locked revisions keep the old one.'],
        ['Delete', 'Click the bin. If the record is in use, Redroom tells you where.'],
        ['Find', 'Search by name, phone or email. Employees also match by skill and type of work.'],
        ['Export', '“Download CSV” saves the rows that are on screen.'],
      ] },
      { kind: 'facts', items: [
        ['Employee', 'Can sign in as the design team. Skills and project types put them first when you pick a team.'],
        ['Client', 'Can sign in to their portal. Open it with “Client portal” in the form.'],
      ] },
    ],
  },
  {
    id: 'master-lists', group: 'data', title: 'Lists that fill the forms', summary: 'Property types, styles, client types, job roles, skills, supplier trades and payment methods.', routes: ['/master'], open: { to: '/master?kind=propertyTypes', label: 'Open lists' },
    blocks: [
      { kind: 'steps', items: [
        ['Open a list', 'Choose “Lists” on the master data page, or pick one in the submenu.'],
        ['Add or rename', 'Click the red button to add. Click the pencil to rename: projects, people and payments with the old name follow.'],
        ['See who uses it', 'Click a row with “Used in” to open its projects, people or invoices.'],
        ['Delete', 'Click the bin. A choice that is in use can’t be deleted, and each list keeps at least one.'],
      ] },
      { kind: 'note', text: 'Furniture categories and the four types of work are fixed, because the 3D shapes and the studio tools depend on them.' },
    ],
  },
  {
    id: 'import-csv', group: 'data', title: 'Import from Excel', summary: 'Bring in many records at once.', routes: ['/import'], open: { to: '/import', label: 'Open import' },
    blocks: [
      { kind: 'steps', items: [
        ['Take the template', 'Choose the type of data and click “Template”.'],
        ['Fill it in', 'Keep the first row. Separate several skills in one cell with a semicolon.'],
        ['Save as CSV', 'In Excel or Google Sheets, export the sheet as CSV.'],
        ['Check and import', 'Choose the file. Rows with a problem say why, and the other rows are imported.'],
      ] },
      { kind: 'note', text: 'A name that already exists is updated. Empty cells keep the old value.' },
    ],
  },
  {
    id: 'settings', group: 'setup', title: 'Set up the studio', summary: 'Company details, standard percentages and this laptop.', routes: ['/settings'], open: { to: '/settings', label: 'Open settings' },
    blocks: [
      { kind: 'steps', items: [
        ['Fill in the company', 'The name, address and phone appear on quotations and invoices.'],
        ['Set the percentages', 'New projects start with this overhead, margin and VAT. Existing projects keep their own.'],
        ['Place the menu', 'Choose the side or the top under “Menu position”.'],
        ['Tune the 3D', 'Redroom measures this laptop and picks a level. Choose a lower one if walking feels slow.'],
      ] },
      { kind: 'note', text: '“Restore sample data” deletes all your projects, contracts and catalog changes for good.' },
    ],
  },
]

/** How well a route pattern fits a path: the number of exact parts, or -1 when it does not fit. */
function fit(route: string, pathname: string): number {
  const [want, have] = [route, pathname].map((path) => path.split('/').filter(Boolean)) as [string[], string[]]
  if (want.length !== have.length || want.some((part, i) => part !== ':id' && part !== have[i])) return -1
  return want.filter((part) => part !== ':id').length
}

/** The sections about the open page. An unknown page gets the first steps. */
export function sectionsFor(pathname: string): GuideSection[] {
  const scored = GUIDE.map((section) => ({ section, score: Math.max(...section.routes.map((r) => fit(r, pathname))) }))
  const best = Math.max(...scored.map((s) => s.score))
  return best < 0 ? [GUIDE[0]!] : scored.filter((s) => s.score === best).map((s) => s.section)
}

/** What this account can use. The client section is also for the studio, which helps clients with it. */
export const guideFor = (account: Account) => GUIDE.filter((s) => s.group === 'clients' || canOpen(account, s.routes[0]!))

const textOf = (s: GuideSection) => [s.title, s.summary, ...s.blocks.flatMap((b) => (b.kind === 'note' ? [b.text] : b.items.flat()))].join(' ').toLowerCase()

/** Sections that hold every word of the query. */
export function searchGuide(sections: readonly GuideSection[], query: string): GuideSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return sections.filter((s) => words.every((w) => textOf(s).includes(w)))
}
