import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The module as a newly opened page has it: nothing loaded yet, but with the browser's stored data. */
async function openPage() {
    vi.resetModules();
    return import('@/api/cache');
}

beforeEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true });
});

describe('game data cache', () => {
    it('is usable at once in this tab', async () => {
        const page = await openPage();
        void page.setCachedData('Skills', [{ key: 'ATHL' }]);
        expect(page.getLoadedData('Skills')).toEqual([{ key: 'ATHL' }]);
    });

    it('is still there at the next visit, and then answers without waiting too', async () => {
        await (await openPage()).setCachedData('Skills', [{ key: 'ATHL' }]);

        const page = await openPage();
        expect(page.getLoadedData('Skills')).toBeNull();
        expect(await page.getCachedData('Skills')).toEqual([{ key: 'ATHL' }]);
        expect(page.getLoadedData('Skills')).toEqual([{ key: 'ATHL' }]);
    });

    it('does not keep an empty list, so that it is requested again', async () => {
        const page = await openPage();
        await page.setCachedData('Skills', []);
        expect(await page.getCachedData('Skills')).toBeNull();
    });

    it('keeps incomplete data for this tab only', async () => {
        const page = await openPage();
        await page.setCachedData('Skills', [{ key: 'ATHL' }], false);
        expect(page.getLoadedData('Skills')).toEqual([{ key: 'ATHL' }]);
        expect(await (await openPage()).getCachedData('Skills')).toBeNull();
    });

    it('removes only the data that should not be kept', async () => {
        const page = await openPage();
        await page.setCachedData('Skills.v1', [1]);
        await page.setCachedData('Skills.v2', [2]);
        await page.removeCachedData(key => key.endsWith('.v2'));

        const next = await openPage();
        expect(await next.getCachedData('Skills.v1')).toBeNull();
        expect(await next.getCachedData('Skills.v2')).toEqual([2]);
    });

    const refuse = () => { throw new DOMException('Refused', 'SecurityError'); };
    it.each([
        ['to open its database', { value: { open: refuse } }],
        ['any access to it', { get: refuse }],
    ])('works for this tab when the browser refuses %s', async (_, property) => {
        vi.spyOn(console, 'warn').mockImplementation(() => { });
        Object.defineProperty(globalThis, 'indexedDB', { ...property, configurable: true });
        const page = await openPage();
        await page.setCachedData('Skills', [1]);
        expect(await page.getCachedData('Skills')).toEqual([1]);
        expect(await page.getCachedData('Talents')).toBeNull();
    });
});
