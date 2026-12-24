import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { useCachedData } from '@/pages/utils/fetcher';
import { ThemeProvider } from '@/components/ui/theme-context';
import { login } from '@/api/authentication';
import { createCharacter } from '@/stores/characterStore';

vi.mock('@/api/authentication', () => ({ login: vi.fn(), signup: vi.fn() }));

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(),
    useCachedData: vi.fn(),
}));

const open = (address: string) => render(<ThemeProvider><MemoryRouter initialEntries={[address]}><App /></MemoryRouter></ThemeProvider>);

beforeEach(() => {
    createCharacter(); // the builder only opens with one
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
        expect(screen.getAllByRole('banner')).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
    });

    it('keeps the player logged in on the way to another page', async () => {
        vi.mocked(login).mockResolvedValue({ success: true, message: '' });
        open('/');
        fireEvent.click(screen.getByRole('button', { name: 'Login' }));
        fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'leia' } });
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'alderaan' } });
        fireEvent.submit(screen.getByLabelText('Password').closest('form')!);
        await screen.findByText('Logged in as: leia');
        fireEvent.click(screen.getByRole('link', { name: 'GM' }));
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
        expect(screen.getByText('Logged in as: leia')).toBeInTheDocument();
    });
});
