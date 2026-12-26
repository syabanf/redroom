import { createContext } from 'react'

/** The wizard's position, provided by the wizard so StepShell needs no props for its kicker and progress bar. */
export const WizardProgress = createContext({ step: 1, total: 1 })
