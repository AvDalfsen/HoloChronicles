import { beforeEach, describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '@/components/character/sideBar';
import { useCharacterStore } from '@/stores/characterStore';

beforeEach(() => { localStorage.clear(); useCharacterStore.getState().resetCharacter(); });

describe('the sandbox mode switch', () => {
    it('is off at first, and is saved with the character', () => {
        render(<MemoryRouter><Sidebar /></MemoryRouter>);
        const toggle = screen.getByRole('switch', { name: 'Sandbox mode' });
        expect(toggle).not.toBeChecked();
        fireEvent.click(toggle);
        expect(toggle).toBeChecked();
        expect(useCharacterStore.getState().character.unlimitedExperience).toBe(true);
        fireEvent.click(toggle);
        expect(useCharacterStore.getState().character.unlimitedExperience).toBeUndefined();
    });
});

describe('sidebar starting-specialization navigation', () => {
    it.each([{ specializations: [] }, { specializations: [''] }, { specializations: ['', 'EXTRA'] }])('requires a real starting choice when saved slots are $specializations', ({ specializations }) => {
        useCharacterStore.getState().updateCharacter({ career: 'CAREER', specializations });
        render(<MemoryRouter><Sidebar /></MemoryRouter>);
        for (const name of ['Skills and characteristics', 'Talents']) {
            expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
            expect(screen.getByText(name)).toHaveAttribute('aria-disabled', 'true');
        }
    });
    it('enables advancement screens after the starting choice', () => {
        useCharacterStore.getState().updateCharacter({ career: 'CAREER', specializations: ['SPEC', 'EXTRA'] });
        render(<MemoryRouter><Sidebar /></MemoryRouter>);
        for (const name of ['Skills and characteristics', 'Talents']) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    });
});
