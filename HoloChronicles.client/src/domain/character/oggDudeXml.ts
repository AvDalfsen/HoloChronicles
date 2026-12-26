// Reading and writing the XML of OggDude's files. Everything can be missing: he leaves out zeros, false and empty text.

export const child = (parent: Element | undefined, name: string) => parent && Array.from(parent.children).find(item => item.tagName === name);
export const find = (parent: Element | undefined, ...path: string[]) => path.reduce(child, parent);
export const readText = (parent: Element | undefined, ...path: string[]) => find(parent, ...path)?.textContent ?? '';
/** Not a number when the file is damaged there, which readCharacter then refuses. */
export const readNumber = (parent: Element | undefined, ...path: string[]) => Number(readText(parent, ...path));
export const readFlag = (parent: Element | undefined, name: string) => readText(parent, name).trim() === 'true';
export const listOf = (parent: Element | undefined, ...path: string[]) => Array.from(find(parent, ...path)?.children ?? []);
export const readKeys = (parent: Element | undefined, ...path: string[]) => listOf(parent, ...path).map(item => item.textContent ?? '');
export const readSum = (parent: Element | undefined, ...path: string[]) => listOf(parent, ...path).reduce((sum, item) => sum + Number(item.textContent), 0);

/** Characters that XML can't hold, which a player could still paste into a text field. */
export const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
export type Content = string | number | boolean | undefined;

export function add(parent: Element, name: string): Element {
    return parent.appendChild(parent.ownerDocument.createElementNS(null, name));
}
export const ensure = (parent: Element, ...path: string[]) => path.reduce((element, name) => child(element, name) ?? add(element, name), parent);

export function write(parent: Element, name: string, content: Content) {
    if (!content) child(parent, name)?.remove();
    else ensure(parent, name).textContent = String(content).replace(NOT_IN_XML, '');
}
export function writeAll(parent: Element, contents: Record<string, Content>): Element {
    for (const [name, content] of Object.entries(contents)) write(parent, name, content);
    return parent;
}
/** The item of a list with this key, added when it isn't there. */
export function ensureItem(list: Element, name: string, key: string): Element {
    return Array.from(list.children).find(item => readText(item, 'Key') === key) ?? writeAll(add(list, name), { Key: key });
}
