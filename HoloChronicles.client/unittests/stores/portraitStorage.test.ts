import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const drawn: { width: number; height: number }[] = [];
let written: string[]; // the types this browser can write
let size = { width: 6000, height: 3000 };

async function openPage() {
    vi.resetModules();
    const [storage, store, saves] = [await import('@/stores/portraitStorage'), await import('@/stores/characterStore'), await import('@/stores/characterStorage')];
    return { ...storage, ...store, openId: () => saves.useSaveStatus.getState().openId!, portrait: () => store.useCharacterStore.getState().character.portrait };
}
const file = new Blob(['art'], { type: 'image/bmp' });

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    drawn.length = 0;
    written = ['image/webp', 'image/jpeg'];
    size = { width: 6000, height: 3000 };
    Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ ...size, close: vi.fn() })));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: (_: unknown, _x: number, _y: number, width: number, height: number) => drawn.push({ width, height }), fillRect: vi.fn(),
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => {
        const result = written.includes(type!) ? type! : 'image/png'; // what browsers do with a type they can't write
        done({ type: result, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer } as Blob);
    });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('storing a portrait', () => {
    it('scales large art down, keeps its proportions, and still has it at the next visit', async () => {
        const id = await (await openPage()).savePortrait(file);
        expect(drawn).toEqual([{ width: 2048, height: 1024 }]);
        const stored = await (await openPage()).loadPortrait(id);
        expect(stored).toMatchObject({ type: 'image/webp', size: 3 });
    });

    it('does not enlarge small art', async () => {
        size = { width: 300, height: 400 };
        await (await openPage()).savePortrait(file);
        expect(drawn).toEqual([{ width: 300, height: 400 }]);
    });

    it('uses JPEG where the browser cannot write WebP', async () => {
        written = ['image/jpeg'];
        const page = await openPage();
        expect((await page.loadPortrait(await page.savePortrait(file)))?.type).toBe('image/jpeg');
    });

    it('explains why it refuses a file, and a browser that refuses to store it', async () => {
        const page = await openPage();
        vi.mocked(createImageBitmap).mockRejectedValueOnce(new DOMException('no image', 'InvalidStateError'));
        await expect(page.savePortrait(file)).rejects.toThrow('can\'t be opened as a picture');

        vi.spyOn(console, 'error').mockImplementation(() => { });
        vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
        await expect(page.savePortrait(file)).rejects.toThrow('couldn\'t store this picture');
    });
});

describe('the portrait of a character', () => {
    it('is replaced and removed together with its stored picture', async () => {
        const page = await openPage();
        page.createCharacter('Leia');
        await page.changePortrait(file);
        const first = page.portrait()!;
        await page.changePortrait(file);
        const second = page.portrait()!;
        expect(second).not.toBe(first);
        expect(await page.loadPortrait(first)).toBeNull();
        expect(await page.loadPortrait(second)).not.toBeNull();

        await page.changePortrait(null);
        expect(page.portrait()).toBeUndefined();
        expect(await page.loadPortrait(second)).toBeNull();
    });

    it('is deleted with its character', async () => {
        const page = await openPage();
        page.createCharacter('Leia');
        await page.changePortrait(file);
        const id = page.portrait()!;
        page.deleteCharacter(page.openId());
        await vi.waitFor(async () => expect(await page.loadPortrait(id)).toBeNull());
    });

    it('never ends up with a character that was opened in the meantime', async () => {
        const page = await openPage();
        page.createCharacter('Leia');
        const change = page.changePortrait(file);
        page.createCharacter('Han');
        await change;
        expect(page.portrait()).toBeUndefined();
    });

    it('stays as it is when the new file is refused', async () => {
        const page = await openPage();
        page.createCharacter('Leia');
        await page.changePortrait(file);
        const id = page.portrait()!;
        vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('no image'));
        await expect(page.changePortrait(file)).rejects.toThrow();
        expect(page.portrait()).toBe(id);
        expect(await page.loadPortrait(id)).not.toBeNull();
    });
});
