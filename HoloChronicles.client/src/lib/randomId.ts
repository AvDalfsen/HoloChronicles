/** A random id. crypto.randomUUID would do, but browsers only offer it on https and localhost. */
export function newRandomId(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
