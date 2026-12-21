import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Skills from '@/pages/character/skills';
import Sidebar from '@/components/character/sideBar';
import { useCharacterStore } from '@/stores/characterStore';
import { useCachedData, CHARACTERISTICS_API, SPECIES_API_KEY } from '@/pages/utils/fetcher';
import type { Characteristic } from '@/types/characteristic';
import type { Species } from '@/types/species';
import { humanSpecies } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(),
    useCachedData: vi.fn(),
}));

function mockDefinitions(
    species: Species[] = [humanSpecies],
    characteristics: Characteristic[] = [{ key: 'BR', name: 'Brawn', abbrev: 'Br' }],
) {
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: (url === SPECIES_API_KEY ? species : url === CHARACTERISTICS_API ? characteristics : []) as T,
        loading: false,
        error: null,
    }));
}

function renderEditor() {
    render(<MemoryRouter><Skills /><Sidebar /></MemoryRouter>);
}

const strip = () => screen.getByRole('region', { name: 'Characteristics' });

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ species: humanSpecies.key });
    mockDefinitions();
});

describe('characteristics strip and sidebar', () => {
    it('shows the quoted charge, updates ranks and sidebar, and undoes the purchase', () => {
        renderEditor();
        expect(within(strip()).getAllByText('Next: 30 XP')).toHaveLength(6);
        fireEvent.click(screen.getByRole('button', { name: 'Increase Brawn' }));
        expect(screen.getByLabelText('Brawn total')).toHaveTextContent('3');
        expect(screen.getByRole('complementary')).toHaveTextContent(/spent\s*30; rem\s*80/);
        expect(screen.getByRole('button', { name: 'Undo Brawn purchase' })).toHaveAttribute('title', 'Refund 30 XP');

        fireEvent.click(screen.getByRole('button', { name: 'Undo Brawn purchase' }));
        expect(screen.getByLabelText('Brawn total')).toHaveTextContent('2');
        expect(screen.getByRole('complementary')).toHaveTextContent(/spent\s*0; rem\s*110/);
    });

    it('explains an unaffordable increase and leaves it disabled', () => {
        const character = useCharacterStore.getState().character;
        useCharacterStore.setState({ character: {
            ...character,
            xp: 1000,
            experience: { ...character.experience, usedExperience: 90 },
        } });
        renderEditor();
        expect(screen.getByRole('button', { name: 'Increase Brawn' })).toBeDisabled();
        const brawn = within(strip()).getByRole('group', { name: 'Brawn' });
        expect(within(brawn).getByText('Not enough XP')).toHaveAttribute('title', 'This increase costs 30 XP; 20 XP is available.');
        expect(screen.getByRole('complementary')).toHaveTextContent(/spent\s*90; rem\s*20/);
    });

    it('uses a definition key even when the display name changes', () => {
        mockDefinitions([humanSpecies], [{ key: 'BR', name: 'Strength' }]);
        renderEditor();
        fireEvent.click(screen.getByRole('button', { name: 'Increase Strength' }));
        expect(useCharacterStore.getState().character.characteristics.brawn.bought).toBe(1);
    });

    it('refunds an imported rank at its recalculated price', () => {
        const character = useCharacterStore.getState().character;
        character.characteristics.brawn.bought = 1;
        character.experience.usedExperience = 30;
        renderEditor();
        expect(screen.getByRole('button', { name: 'Undo Brawn purchase' })).toHaveAttribute('title', 'Refund 30 XP');
        fireEvent.click(screen.getByRole('button', { name: 'Undo Brawn purchase' }));
        expect(useCharacterStore.getState().character.experience.usedExperience).toBe(0);
    });

    it('shows a missing-species notice and keeps the purchase buttons disabled', () => {
        mockDefinitions([]);
        const before = useCharacterStore.getState().character;
        renderEditor();
        expect(screen.getByRole('alert')).toHaveTextContent('selected species definitions are missing');
        expect(screen.getByRole('button', { name: 'Increase Brawn' })).toBeDisabled();
        expect(useCharacterStore.getState().character).toBe(before);
    });

    it('asks for a species when none is chosen', () => {
        useCharacterStore.getState().updateCharacter({ species: '' });
        renderEditor();
        expect(screen.getByRole('alert')).toHaveTextContent('Choose a species to buy characteristics.');
    });
});
