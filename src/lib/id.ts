// crypto.randomUUID is missing on plain http, such as a phone that opens the app by its LAN address.
export const newId = (prefix: string) =>
  `${prefix}-${crypto.getRandomValues(new Uint32Array(1))[0]!.toString(16).padStart(8, '0')}`
