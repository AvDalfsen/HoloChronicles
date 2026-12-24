import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { useCachedData } from '@/pages/utils/fetcher';
import { ThemeProvider } from '@/components/ui/theme-context';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(),
    useCachedData: vi.fn(),
}));

const open = (address: string) => render(<ThemeProvider><MemoryRouter initialEntries={[address]}><App /></MemoryRouter></ThemeProvider>);

beforeEach(() => {
    vi.mocked(useCachedData).mockReturnValue({ data: null, loading: true, error: null, retry: vi.fn() });
});

describe('addresses', () => {
    it.each(['/gm', '/data', '/editor', '/nowhere', '/character/nowhere'])('shows "page not found" with the top bar at %s', address => {
        open(address);
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Go to the start page' })).toHaveAttribute('href', '/');
        expect(screen.getByRole('link', { name: 'HoloChronicles' })).toBeInTheDocument();
    });

    it('keeps the builder\'s menu at an unknown address inside the builder', () => {
        open('/character/build/nowhere');
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Species' })).toBeInTheDocument();
    });

    it.each(['/', '/character', '/character/build', '/character/build/talents', '/character/testCharacter'])('still opens %s', address => {
        open(address);
        expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull();
    });
});
