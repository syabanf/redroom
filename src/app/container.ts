import { createServices } from '@/application/services'
import { createLocalPorts } from '@/infrastructure/local'

export const services = createServices(createLocalPorts())
