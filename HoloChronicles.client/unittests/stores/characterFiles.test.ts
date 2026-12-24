import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OggDudeDefinitions } from '@/domain/character/oggDudeFile';
import { downloadFile } from '@/lib/download';
import { downloadRawCharacter, exportCharacter, importCharacter } from '@/stores/characterFiles';
import { listSavedCharacters, SAVE_VERSION } from '@/stores/characterStorage';
import { deleteCharacter } from '@/stores/characterStore';
import { loadOggDudeFile } from '@/stores/oggDudeStorage';
import { loadPortrait, restorePortrait } from '@/stores/portraitStorage';
import type { Character } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { humanSpecies, skillDefinitions } from '../fixtures/character';

vi.mock('@/lib/download', () => ({ downloadFile: vi.fn() }));

const definitions = { ...skillDefinitions, species: [humanSpecies], talents: [] } as OggDudeDefinitions;
const leia = (): Character => ({ ...createDefaultCharacter(), name: 'Leia', background: 'Raised on Alderaan' });
const exported = () => vi.mocked(downloadFile).mock.lastCall!;
/** Starts as a PNG does, then every byte value, over the size that is converted in one part. */
const ART = Uint8Array.from({ length: 100_000 }, (_, index) => [0x89, 0x50, 0x4e, 0x47][index] ?? index % 256);
const art = () => new Blob([ART], { type: 'image/png' });
const saved = (id: string) => listSavedCharacters().find(item => item.id === id)!.character!;

async function importNew(text: string) {
    const result = await importCharacter(text, []);
    if (!result.ok) throw new Error(result.message);
    return result;
}

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 900, height: 1200, close: vi.fn() })));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('exporting and importing a character', () => {
    it('gives back the same character with the same portrait, as separate copies', async () => {
        const portrait = await restorePortrait(art());
        expect(await exportCharacter({ ...leia(), portrait }, definitions)).toBeNull();
        expect(exported()[0]).toBe('Leia.xml');

        const first = await importNew(exported()[1]);
        const second = await importNew(exported()[1]);
        expect(first.warning).toBeUndefined();
        expect(saved(first.id)).toMatchObject({ name: 'Leia', background: 'Raised on Alderaan', species: 'HUMAN', xp: 110 });
        const { portrait: picture, oggDudeFile } = saved(first.id);
        expect(new Uint8Array(await (await loadPortrait(picture!))!.arrayBuffer())).toEqual(ART);

        deleteCharacter(first.id);
        await vi.waitFor(async () => expect(await loadPortrait(picture!)).toBeNull());
        await vi.waitFor(async () => expect(await loadOggDudeFile(oggDudeFile!)).toBeUndefined());
        expect(await loadPortrait(saved(second.id).portrait!)).not.toBeNull();
        expect(await loadOggDudeFile(saved(second.id).oggDudeFile!)).toBeDefined();
    });

    it('keeps what the app does not support', async () => {
        await exportCharacter(leia(), definitions);
        const { id } = await importNew(exported()[1].replace('<Gear/>', '<Gear><CharGear><Key>ROPE</Key></CharGear></Gear>'));
        await exportCharacter({ ...saved(id), name: 'Organa' }, definitions);
        expect(exported()[1]).toContain('<Gear><CharGear><Key>ROPE</Key></CharGear></Gear>');
        expect(exported()[1]).toContain('<CharName>Organa</CharName>');
    });

    it('says what it could not export', async () => {
        const message = await exportCharacter({ ...leia(), portrait: 'gone', oggDudeFile: 'gone' }, definitions);
        expect(message).toContain('without its portrait and what only OggDude\'s generator supports');
    });

    it.each([['Darth "Vader" / Anakin?', 'Darth Vader Anakin.xml'], ['', 'character.xml'], ['...', 'character.xml']])('names the file of %j %s', async (name, fileName) => {
        await exportCharacter({ ...leia(), name }, definitions);
        expect(exported()[0]).toBe(fileName);
    });

    it('still imports the character when only its portrait is damaged', async () => {
        await exportCharacter(leia(), definitions);
        const result = await importNew(exported()[1].replace('</Character>', '<Portrait>*</Portrait></Character>'));
        expect(result.warning).toContain('without its portrait');
        expect(saved(result.id).name).toBe('Leia');
    });
});

describe('a character as the app stores it', () => {
    it('comes back with its portrait in the same browser', async () => {
        downloadRawCharacter({ ...leia(), portrait: await restorePortrait(art()) });
        expect(exported()[0]).toBe('Leia.json');
        const { id, warning } = await importNew(exported()[1]);
        expect(warning).toBeUndefined();
        expect(await loadPortrait(saved(id).portrait!)).not.toBeNull();
    });

    it('comes back without it in another browser, and from an older download', async () => {
        const { id, warning } = await importNew(JSON.stringify({ ...leia(), portrait: 'elsewhere' }));
        expect(warning).toContain('doesn\'t have the picture');
        expect(saved(id)).toEqual(leia());
    });
});

describe('refusing a file', () => {
    it.each([
        ['another kind of file', 'hello', 'isn\'t a character file'],
        ['other JSON', '[1, 2]', 'doesn\'t contain a character'],
        ['nothing', 'null', 'doesn\'t contain a character'],
        ['other XML', '<?xml version="1.0"?><Species />', 'isn\'t a character from OggDude'],
        ['a newer version', JSON.stringify({ state: { character: {} }, version: SAVE_VERSION + 1 }), 'newer version'],
    ])('explains what is wrong with %s', async (_, text, reason) => {
        expect(await importCharacter(text, [])).toMatchObject({ ok: false, message: expect.stringContaining(reason) });
        expect(listSavedCharacters()).toEqual([]);
    });

    it('leaves nothing behind when the browser can\'t store the character', async () => {
        await exportCharacter({ ...leia(), portrait: await restorePortrait(art()) }, definitions);
        vi.spyOn(console, 'error').mockImplementation(() => { });
        const put = vi.spyOn(IDBObjectStore.prototype, 'put');
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
        expect(await importCharacter(exported()[1], [])).toMatchObject({ ok: false, message: expect.stringContaining('storage is full') });
        const [file, portrait] = put.mock.calls.map(call => call[1] as string);
        expect(await loadOggDudeFile(file)).toBeUndefined();
        expect(await loadPortrait(portrait)).toBeNull();
    });
});
