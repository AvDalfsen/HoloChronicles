import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import SpeciesPage from '@/pages/character/species';
import { useCharacterStore } from '@/stores/characterStore';
import {
    useCachedData, SPECIES_API_KEY, SKILLS_API_KEY, CAREERS_API_KEY, SPECIALIZATIONS_API_KEY, TALENTS_API_KEY,
} from '@/pages/utils/fetcher';
import type { Species } from '@/types/species';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(),
    useCachedData: vi.fn(),
}));

const human: Species = { ...humanSpecies, optionChoices: [{ key: 'HUMANAB', name: 'Skills', options: [{ key: 'HUMANABSK', name: 'Non-career skills',
    startingSkillTraining: [{ skillCount: 2, requirement: { nonCareer: true } }] }] }] };
const aqualish: Species = { ...humanSpecies, key: 'AQUA', name: 'Aqualish', subSpeciesList: [
    { key: 'SUB1', name: 'Aquala', skillModifiers: [{ key: 'ATHL', rankStart: 1 }] }, { key: 'SUB2', name: 'Ualaq', startingChars: { brawn: 3 } }] };
const bothan: Species = { ...humanSpecies, key: 'BOTH', name: 'Bothan', startingChars: { ...humanSpecies.startingChars, brawn: 1 },
    startingAttrs: { experience: 100, woundThreshold: 10, strainThreshold: 11 },
    skillModifiers: [{ key: 'STEALTH', rankStart: 1 }], talentModifiers: [{ key: 'CONV', rankAdd: 1 }] };

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: 'CAREER', specializations: ['SPEC'] });
    const data: Record<string, unknown> = {
        [SPECIES_API_KEY]: [human, bothan, aqualish],
        [SKILLS_API_KEY]: skillDefinitions.skills,
        [CAREERS_API_KEY]: skillDefinitions.careers,
        [SPECIALIZATIONS_API_KEY]: skillDefinitions.specializations,
        [TALENTS_API_KEY]: [{ key: 'CONV', name: 'Convincing Demeanor' }],
    };
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({ data: data[url] as T, loading: false, error: null }));
});

describe('species page', () => {
    it('selects a species and shows its free skill ranks and talents', () => {
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Bothan'));
        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        const character = useCharacterStore.getState().character;
        expect(character.species).toBe('BOTH');
        expect(character.skills.find(skill => skill.key === 'STEALTH')?.rank.speciesRanks).toBe(1);
        const features = screen.getByRole('region', { name: 'Species features' });
        expect(features).toHaveTextContent('Stealth 1');
        expect(features).toHaveTextContent('Convincing Demeanor');
    });

    it('asks before refunding bought characteristics, and cancelling changes nothing', () => {
        useCharacterStore.getState().adjustCharacteristicPurchase('brawn', 1, human);
        const before = useCharacterStore.getState().character;
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Bothan'));
        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        const dialog = screen.getByRole('dialog', { name: 'Confirm species change' });
        expect(dialog).toHaveTextContent('Undo 1 bought brawn rank and refund 30 XP');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        expect(useCharacterStore.getState().character).toBe(before);
        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(useCharacterStore.getState().character).toMatchObject({ species: 'BOTH', experience: { usedExperience: 0 } });
    });

    it('lets a Human pick non-career skills only', () => {
        useCharacterStore.getState().updateCharacter({ specializations: [] });
        render(<SpeciesPage />);
        const picks = screen.getByRole('group', { name: /Free ranks in non-career skills: 0 of 2 chosen/ });
        expect(within(picks).queryByLabelText('Athletics')).toBeNull();
        fireEvent.click(within(picks).getByLabelText('Stealth'));
        expect(useCharacterStore.getState().character.speciesChoices?.nonCareerSkills).toEqual(['STEALTH']);
        expect(screen.getByRole('group', { name: /1 of 2 chosen/ })).toBeInTheDocument();
    });

    it('lists sub-species before selection and lets the current species switch between them', () => {
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Aqualish'));
        expect(screen.getByRole('region', { name: 'Species features' })).toHaveTextContent('Sub-species: Aquala, Ualaq. Select the species to choose one.');
        fireEvent.click(screen.getByRole('button', { name: 'Select Aqualish' }));
        fireEvent.change(screen.getByLabelText('Sub-species'), { target: { value: 'SUB2' } });
        const character = useCharacterStore.getState().character;
        expect(character.speciesChoices?.subSpeciesKey).toBe('SUB2');
        expect(character.characteristics.brawn.species).toBe(3);
    });
});
