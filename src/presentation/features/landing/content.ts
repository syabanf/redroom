export interface Service {
  id: string
  name: string
  text: string
  points: readonly { title: string; text: string; image: string }[]
}

export const SERVICES: readonly Service[] = [
  {
    id: 'interior', name: 'Interior design', text: 'Layout, materials, ready-made and custom furniture for houses, apartments and offices.',
    points: [
      { title: 'Living room', text: 'You pick furniture inside the 3D model.', image: 'living' },
      { title: 'Kitchen', text: 'We price cabinets down to each cut board.', image: 'kitchen' },
      { title: 'Bedroom', text: 'Floor, paint and ceiling per room.', image: 'bedroom' },
    ],
  },
  {
    id: 'architecture', name: 'Architecture', text: 'New buildings and renovations, from the first plan to working drawings.',
    points: [
      { title: 'Building', text: 'Volume, openings and roof.', image: 'house' },
      { title: 'Plans and sections', text: 'Technical dimensions for each floor.', image: 'cut' },
    ],
  },
  {
    id: 'plumbing', name: 'Plumbing', text: 'We draw clean and waste water pipes on the same plan as the walls and cabinets.',
    points: [
      { title: 'Pipe routes', text: 'You see them inside the wall before anyone installs them.', image: 'mep' },
      { title: 'Sanitary points', text: 'They follow the kitchen cabinets.', image: 'kitchen' },
    ],
  },
  {
    id: 'electrical', name: 'Electrical', text: 'Lights, sockets, switches, data points and panels, with the length of every cable.',
    points: [
      { title: 'Cable routes', text: 'Their length goes into the budget.', image: 'mep' },
      { title: 'Lighting', text: 'We test lamp positions in the 3D model.', image: 'living' },
    ],
  },
]

export const STAGES = [
  { title: 'Brief and floor plan', text: 'You tell us your needs, style and budget. We import the plan or measure the rooms again.', image: 'study' },
  { title: '3D design', text: 'Every wall, material and piece of furniture goes into one model that you can walk through in a browser.', image: 'cut' },
  { title: 'Budget and revisions', text: 'The price changes with the design. You approve it or ask for changes on your own page.', image: 'bedroom' },
  { title: 'Working drawings', text: 'Builders get sizes, cutting lists, pipe and cable routes from the model you approved.', image: 'mep' },
  { title: 'Installation', text: 'You follow milestones, invoices and payments in the client portal until handover.', image: 'living' },
] as const

export const picture = (name: string) => `/landing/${name}.webp`

/** The menus of the app, each with a picture of its own screen. */
export const APP_MENUS = [
  { id: 'home', name: 'Home', text: 'Money received, late invoices and the next milestones on one screen.', image: 'app-home' },
  { id: 'studio', name: '3D studio', text: 'Move furniture, change the paint and watch the price at the bottom of the screen.', image: 'app-studio' },
  { id: 'bim', name: 'BIM model', text: 'Walls, pipes, cables and air ducts in one model per floor.', image: 'app-bim' },
  { id: 'drawings', name: 'Drawings', text: 'Dimensioned plans, layouts and installations, ready for PDF or DXF.', image: 'app-drawings' },
  { id: 'budget', name: 'Estimate', text: 'Quantity and price for each piece of work, with its shopping list.', image: 'app-budget' },
  { id: 'catalog', name: 'Catalog', text: 'Sofas, lamps, sanitary ware and custom furniture with sizes and prices.', image: 'app-catalog' },
  { id: 'finance', name: 'Finance', text: 'Contracts, payment terms, invoices and payments for each client.', image: 'app-finance' },
  { id: 'portal', name: 'Client portal', text: 'Clients approve designs and follow their own invoices.', image: 'app-portal' },
] as const

/** Captions of the plan that grows into rooms, by the scroll progress at which each one starts. */
export const GROWTH = [
  { from: 0, title: 'Floor plan', text: 'Six rooms, 102.9 m². Every line has a size.' },
  { from: 0.16, title: 'Walls', text: 'Walls rise to the ceiling with doors and windows in place.' },
  { from: 0.48, title: 'Furniture', text: 'Each item drops into its room and into the budget.' },
  { from: 0.82, title: 'Ready to walk', text: 'You tour the rooms in a browser before the builders arrive.' },
] as const
