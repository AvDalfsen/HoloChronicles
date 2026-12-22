import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveWarning } from '@/components/character/saveWarning';
import { useCharacterStore } from '@/stores/characterStore';

const store = () => useCharacterStore.getState();
const savedName = () => JSON.parse(localStorage.getItem('swrpg-character')!).state.character.name;
const refuseSaves = () => vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
});

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => { });
    store().resetCharacter('Saved');
    render(<SaveWarning />);
});
afterEach(() => vi.restoreAllMocks());

describe('a save that the browser refuses', () => {
    it('keeps the change on the screen and warns that it is not saved', () => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        refuseSaves();
        act(() => store().updateCharacter({ name: 'Unsaved' }));
        expect(store().character.name).toBe('Unsaved');
        expect(savedName()).toBe('Saved');
        expect(screen.getByRole('alert')).toHaveTextContent('Your latest changes aren\'t saved.');
    });

    it('keeps warning when another attempt fails, and saves everything once it works', () => {
        const refusal = refuseSaves();
        act(() => store().updateCharacter({ name: 'Unsaved' }));
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(screen.getByRole('alert')).toBeInTheDocument();

        refusal.mockRestore();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(savedName()).toBe('Unsaved');
    });

    it('stops warning when a later change is saved', () => {
        const refusal = refuseSaves();
        act(() => store().updateCharacter({ name: 'Unsaved' }));
        refusal.mockRestore();
        act(() => store().grantExperience(5));
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(savedName()).toBe('Unsaved');
    });
});
