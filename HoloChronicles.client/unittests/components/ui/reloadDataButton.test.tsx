import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setCachedData } from '@/api/cache';
import { ReloadDataButton } from '@/components/ui/reloadDataButton';
import { SKILLS_CACHE_KEY } from '@/pages/utils/fetcher';

const onCleared = vi.fn();
/** What a newly opened page finds in the browser. */
async function storedData() {
    vi.resetModules();
    return (await import('@/api/cache')).getCachedData(SKILLS_CACHE_KEY);
}
const click = () => fireEvent.click(screen.getByRole('button', { name: 'Reload game data' }));

beforeEach(async () => {
    onCleared.mockReset();
    await setCachedData(SKILLS_CACHE_KEY, ['old']);
    render(<ReloadDataButton onCleared={onCleared} />);
});
afterEach(() => vi.unstubAllGlobals());

it('removes the stored game data, and then starts the page again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')));
    click();
    await waitFor(() => expect(onCleared).toHaveBeenCalledOnce());
    expect(await storedData()).toBeNull();
});

it.each([
    ['can\'t be reached', async () => { throw new TypeError('Failed to fetch'); }],
    ['has an error', async () => new Response('', { status: 500 })],
])('keeps the game data when the server %s', async (_, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer));
    click();
    expect(await screen.findByRole('alert')).toHaveTextContent('stays as it was');
    expect(onCleared).not.toHaveBeenCalled();
    expect(await storedData()).toEqual(['old']);
});
