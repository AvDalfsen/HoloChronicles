import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TopBar from '@/components/character/topBar';
import { login, signup } from '@/api/authentication';

vi.mock('@/api/authentication', () => ({ login: vi.fn(), signup: vi.fn() }));
vi.mock('@/components/ui/themeMenu', () => ({ ThemeMenu: () => null }));

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** What the browser does when the player presses Enter in a field of a form. */
const submit = () => fireEvent.submit(screen.getByLabelText('Password').closest('form')!);

beforeEach(() => {
    vi.mocked(login).mockReset();
    vi.mocked(signup).mockReset();
    render(<MemoryRouter><TopBar /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
});

describe('login dialog', () => {
    it('logs in when the form is submitted', async () => {
        vi.mocked(login).mockResolvedValue({ success: true, message: '' });
        type('Username', 'leia');
        type('Password', 'alderaan');
        submit();
        expect(await screen.findByText('Logged in as: leia')).toBeInTheDocument();
        expect(login).toHaveBeenCalledExactlyOnceWith('leia', 'alderaan');
        expect(screen.queryByLabelText('Password')).toBeNull();
    });

    it('signs up when the form is submitted, and shows why it was refused', async () => {
        vi.mocked(signup).mockResolvedValue({ success: false, message: 'Username is already taken.' });
        fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
        type('Username', 'leia');
        type('Password', 'alderaan');
        submit();
        expect(await screen.findByText('Username is already taken.')).toBeInTheDocument();
        expect(signup).toHaveBeenCalledExactlyOnceWith('leia', 'alderaan', '');
        expect(login).not.toHaveBeenCalled();
    });
});
