import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LoadError } from '@/components/ui/loadError';
import { useCachedData } from '@/pages/utils/fetcher';

function Things() {
    const things = useCachedData<string[]>('/api/things', 'ThingsCache');
    if (things.loading) return <p>Loading…</p>;
    return things.error ? <LoadError sources={[things]} /> : <p>{things.data?.join()}</p>;
}

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => { });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('explains an outage and loads the data once the player tries again', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    render(<Things />);
    await act(() => vi.advanceTimersByTimeAsync(7500));
    expect(screen.getByRole('alert')).toHaveTextContent('The server can\'t be reached');

    fetchMock.mockResolvedValue(new Response('["Athletics"]'));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText('Athletics')).toBeInTheDocument();
});
