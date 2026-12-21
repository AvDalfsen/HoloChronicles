import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Careers from '@/pages/character/careers';
import { useCharacterStore } from '@/stores/characterStore';
import {
    useCachedData, CAREERS_API_KEY, SKILLS_API_KEY, SPECIALIZATIONS_API_KEY, SPECIES_API_KEY,
} from '@/pages/utils/fetcher';
import type { Career } from '@/types/career';
import type { Species } from '@/types/species';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const smuggler: Career = { key: 'SMUG', name: 'Smuggler', description: 'Smugglers smuggle.', sources: ['Edge of the Empire Core Rulebook - p. 80'],
    careerSkills: ['ATHL', 'STEALTH'], specializations: ['SPEC'] };
const mystic: Career = { key: 'MYSTIC', name: 'Mystic', description: '', sources: ['Force and Destiny Core Rulebook - p. 78'],
    careerSkills: ['STEALTH'], specializations: [], freeRanks: 3, attributes: { forceRating: 1 } };
const droid: Species = { ...humanSpecies, key: 'DROID', name: 'Droid', noForceAbilities: true };
let species: Species[] = [humanSpecies];

beforeEach(() => {
    localStorage.clear();
    species = [humanSpecies];
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: 'SMUG', specializations: [] });
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: ({
            [CAREERS_API_KEY]: [mystic, smuggler],
            [SKILLS_API_KEY]: skillDefinitions.skills,
            [SPECIALIZATIONS_API_KEY]: skillDefinitions.specializations,
            [SPECIES_API_KEY]: species,
        } as Record<string, unknown>)[url] as T,
        loading: false, error: null,
    }));
});

describe('careers page', () => {
    it('groups careers by game line and marks the character\'s own', () => {
        render(<Careers />);
        const rows = within(screen.getByRole('table', { name: 'Careers' })).getAllByRole('row').map(row => row.textContent);
        expect(rows.slice(1)).toEqual([
            'Edge of the Empire', expect.stringMatching(/^Smuggler\(yours\)4—EotE/),
            'Force and Destiny', expect.stringMatching(/^Mystic31FaD/),
        ]);
    });

    it('shows a career that isn\'t yours with its picks, specializations and what switching changes', () => {
        render(<Careers />);
        fireEvent.click(screen.getByText('Mystic'));
        const card = screen.getByLabelText('Career details');
        expect(within(card).getByLabelText('Career at a glance')).toHaveTextContent('Career skills1Free ranks3Force rating1Specializations0');
        expect(within(card).getByRole('region', { name: 'Career skills' })).toHaveTextContent('3 free ranks once chosen');
        expect(within(card).queryAllByRole('checkbox')).toHaveLength(0);
        const changes = within(card).getByRole('region', { name: 'Compared with career' });
        expect(within(changes).getAllByRole('listitem').map(item => item.textContent)).toEqual(['-1 free rank', '+1 Force rating', 'loses Athletics']);
    });

    it('lists the specializations of a career with the career skills each one adds', () => {
        render(<Careers />);
        const specs = screen.getByRole('region', { name: 'Specializations' });
        expect(specs).toHaveTextContent('Test specialization');
        expect(specs).toHaveTextContent('Stealth');
    });

    it('shows the rules background on hovering the info button, and keeps it open on a click', () => {
        render(<Careers />);
        const skills = screen.getByRole('region', { name: 'Career skills' });
        expect(skills).not.toHaveTextContent('other skills cost 5 XP more');
        const info = within(skills).getByRole('button', { name: 'About Career skills' });
        fireEvent.mouseEnter(info);
        expect(screen.getByRole('tooltip')).toHaveTextContent('other skills cost 5 XP more');
        fireEvent.mouseLeave(info);
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(info).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(info);
        expect(info).toHaveAttribute('aria-expanded', 'true');
        expect(skills).toHaveTextContent('other skills cost 5 XP more');
    });

    it('warns when the species can never use a Force career', () => {
        species = [droid];
        useCharacterStore.getState().updateCharacter({ species: 'DROID' });
        render(<Careers />);
        fireEvent.click(screen.getByText('Mystic'));
        expect(screen.getByRole('note')).toHaveTextContent('Your species (Droid) cannot become Force-sensitive');
        fireEvent.click(screen.getByText('Smuggler'));
        expect(screen.queryByRole('note')).toBeNull();
    });

    it('filters careers by career skill but keeps the character\'s own', () => {
        useCharacterStore.getState().updateCharacter({ career: 'MYSTIC' });
        render(<Careers />);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        fireEvent.click(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: 'Career skills: Athletics' }));
        const table = screen.getByRole('table', { name: 'Careers' });
        expect(within(table).getByText('Smuggler')).toBeInTheDocument();
        fireEvent.click(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: 'Career skills: Athletics (required)' }));
        fireEvent.click(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: 'Career skills: Stealth' }));
        // Smuggler has Athletics, so it is ruled out; Mystic is the character's own.
        expect(within(table).queryByText('Smuggler')).not.toBeInTheDocument();
        expect(within(table).getByText('Mystic')).toBeInTheDocument();
    });
});
