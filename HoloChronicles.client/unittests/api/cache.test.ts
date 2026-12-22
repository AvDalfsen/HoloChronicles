import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The module as a newly opened page has it: nothing loaded yet, but with the browser's stored data. */
async function openPage() {
    vi.resetModules();
    return import('@/api/cache');
}

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));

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

    it('removes only the data that should not be kept', async () => {
        const page = await openPage();
        await page.setCachedData('Skills.v1', [1]);
        await page.setCachedData('Skills.v2', [2]);
        await page.removeCachedData(key => key.endsWith('.v2'));

        const next = await openPage();
        expect(await next.getCachedData('Skills.v1')).toBeNull();
        expect(await next.getCachedData('Skills.v2')).toEqual([2]);
    });

    it('works for this tab when the browser refuses its database', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { });
        vi.stubGlobal('indexedDB', { open: () => { throw new DOMException('Refused', 'SecurityError'); } });
        const page = await openPage();
        await page.setCachedData('Skills', [1]);
        expect(await page.getCachedData('Skills')).toEqual([1]);
        expect(await page.getCachedData('Talents')).toBeNull();
    });
});
