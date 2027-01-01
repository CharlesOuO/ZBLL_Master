/** A random id. `randomUUID` is missing on plain http addresses, such as a phone opening the app over Wi-Fi. */
export const newId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
