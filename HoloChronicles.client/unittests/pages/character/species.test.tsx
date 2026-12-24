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
const aqualish: Species = { ...humanSpecies, key: 'AQUA', name: 'Aqualish', sources: ['Far Horizons - p. 1'], subSpeciesList: [
    { key: 'SUB1', name: 'Aquala', skillModifiers: [{ key: 'ATHL', rankStart: 1 }] }, { key: 'SUB2', name: 'Ualaq', startingChars: { brawn: 3 } }] };
const bothan: Species = { ...humanSpecies, key: 'BOTH', name: 'Bothan', sources: ['Book of Spies - p. 12'], startingChars: { ...humanSpecies.startingChars, brawn: 1 },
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

    it('goes through the listed species with the arrow keys, except in a dialog', () => {
        Element.prototype.scrollIntoView = vi.fn(); // jsdom doesn't have it
        useCharacterStore.getState().adjustCharacteristicPurchase('brawn', 1, human);
        render(<SpeciesPage />);
        const shown = () => within(screen.getByLabelText('Species details')).getAllByRole('heading')[0].textContent;
        const press = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key });
        fireEvent.click(screen.getByText('Aqualish'));
        for (const [key, name] of [['ArrowDown', 'Bothan'], ['ArrowDown', 'Human'], ['ArrowDown', 'Aqualish'], ['ArrowUp', 'Human'], ['ArrowUp', 'Bothan']]) {
            expect(press(key)).toBe(false); // false: the page doesn't scroll
            expect(shown()).toBe(name);
        }
        press('ArrowUp', screen.getByLabelText('Find a species'));
        expect(shown()).toBe('Aqualish');
        press('ArrowDown');

        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        expect(press('ArrowDown', screen.getByRole('dialog'))).toBe(true);
        expect(press('ArrowDown')).toBe(true);
        expect(shown()).toBe('Bothan');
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

    it('asks before removing free career ranks when the new species gives fewer', () => {
        const droid: Species = { ...humanSpecies, key: 'DROID', name: 'Droid', optionChoices: [{ key: 'DROIDAB', name: 'Skills', options: [
            { key: 'DROIDABSK', name: 'Career skills', startingSkillTraining: [{ skillCount: 2, requirement: { career: true } }] }] }] };
        const skills = ['One', 'Two', 'Three', 'Four', 'Five'].map(name => ({ ...skillDefinitions.skills[0], key: name.toUpperCase(), name }));
        const read = vi.mocked(useCachedData).getMockImplementation()!;
        vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => url === SPECIES_API_KEY ? { data: [droid, bothan] as T, loading: false, error: null }
            : url === SKILLS_API_KEY ? { data: [...skillDefinitions.skills, ...skills] as T, loading: false, error: null } : read(url) as ReturnType<typeof useCachedData<T>>);
        useCharacterStore.getState().updateCharacter({ species: 'DROID', skills: skills.map(({ key }) => ({ key, isCareer: true, rank: { careerRanks: 1 } })) });
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Bothan'));
        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        expect(screen.getByRole('dialog', { name: 'Confirm species change' })).toHaveTextContent(
            'Remove all 5 free career ranks (One, Two, Three, Four, Five), because you now get 4. You can choose again on the Careers page.');
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        const { character } = useCharacterStore.getState();
        expect(character.species).toBe('BOTH');
        expect(character.skills.filter(skill => skill.rank.careerRanks)).toEqual([]);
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

    it('previews each sub-species before selection and selects the one previewed', () => {
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Aqualish'));
        const subSpecies = screen.getByRole('region', { name: 'Sub-species' });
        expect(subSpecies).toHaveTextContent('AqualaAthletics 1');
        expect(subSpecies).toHaveTextContent('UalaqBrawn 3');
        fireEvent.click(within(subSpecies).getByLabelText('Ualaq'));
        expect(useCharacterStore.getState().character.species).not.toBe('AQUA');
        fireEvent.click(screen.getByRole('button', { name: 'Select Aqualish (Ualaq)' }));
        const character = useCharacterStore.getState().character;
        expect(character.speciesChoices?.subSpeciesKey).toBe('SUB2');
        expect(character.characteristics.brawn.species).toBe(3);
        fireEvent.click(within(screen.getByRole('region', { name: 'Sub-species' })).getByLabelText('Aquala'));
        expect(useCharacterStore.getState().character.speciesChoices?.subSpeciesKey).toBe('SUB1');
    });

    it('shows the starting values up top and what switching species would change', () => {
        render(<SpeciesPage />);
        expect(useCharacterStore.getState().character.species).toBe('HUMAN');
        expect(screen.queryByRole('region', { name: 'Compared with species' })).toBeNull();
        fireEvent.click(screen.getByText('Bothan'));
        expect(screen.getByLabelText('Starting values')).toHaveTextContent('Strain1311 + Wil');
        const comparison = screen.getByRole('region', { name: 'Compared with species' });
        expect(comparison).toHaveTextContent('Compared with Human');
        expect(within(comparison).getAllByRole('listitem').map(item => item.textContent)).toEqual(
            ['-1 Brawn', '-10 XP', '+1 strain threshold base', 'gains Stealth 1', 'gains Convincing Demeanor']);
    });

    it('describes the free picks of a species the character does not have, without checkboxes', () => {
        render(<SpeciesPage />);
        fireEvent.click(screen.getByText('Bothan'));
        fireEvent.click(screen.getByRole('button', { name: 'Select Bothan' }));
        fireEvent.click(screen.getByText('Human'));
        const skills = screen.getByRole('region', { name: 'Skills' });
        expect(skills).toHaveTextContent("one rank each in 2 skills that aren't career skills");
        expect(within(skills).queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('asks for a career before non-career picks', () => {
        useCharacterStore.getState().updateCharacter({ career: '', specializations: [] });
        render(<SpeciesPage />);
        expect(screen.getByRole('region', { name: 'Skills' })).toHaveTextContent('Choose a career first');
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('shows a newly clicked species from the top', () => {
        render(<SpeciesPage />);
        const card = screen.getByLabelText('Species details');
        card.scrollTop = 300;
        fireEvent.click(screen.getByText('Bothan'));
        expect(screen.getByLabelText('Species details').scrollTop).toBe(0);
    });

    it('selects every book by default, and a click on a chip under the search bar removes it', () => {
        render(<SpeciesPage />);
        const table = () => screen.getByRole('table', { name: 'Species' });
        const active = screen.getByRole('list', { name: 'Active filters' });
        expect(within(active).getAllByRole('button').map(chip => chip.textContent)).toEqual(['FH', 'BoS', 'NS']);
        expect(within(table()).getByText('Bothan')).toBeInTheDocument();
        fireEvent.click(within(active).getByRole('button', { name: /^Remove Source: Book of Spies/ }));
        expect(within(table()).queryByText('Bothan')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
        expect(within(table()).getByText('Bothan')).toBeInTheDocument();
    });

    it('keeps only one product line of books with Only, and adds another back with All', () => {
        render(<SpeciesPage />);
        const table = () => screen.getByRole('table', { name: 'Species' });
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Only Edge of the Empire' }));
        expect(within(table()).getByText('Aqualish')).toBeInTheDocument();
        expect(within(table()).queryByText('Bothan')).toBeNull();
        expect(within(table()).queryByText('Human')).toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Select all of Other' }));
        expect(within(table()).getByText('Bothan')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Clear Edge of the Empire' }));
        expect(within(table()).queryByText('Aqualish')).toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Clear Other' }));
        expect(screen.getByLabelText('0 of 3 species shown')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
        expect(screen.getByLabelText('3 of 3 species shown')).toBeInTheDocument();
    });

    it('filters in the pop-out, shows the chips under the search bar, and remembers them', () => {
        const { unmount } = render(<SpeciesPage />);
        const table = () => screen.getByRole('table', { name: 'Species' });
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        const features = within(dialog).getByRole('group', { name: 'Features' });
        fireEvent.click(within(features).getByRole('button', { name: 'Features: Has sub-species' }));
        expect(within(table()).queryByText('Bothan')).toBeNull();
        expect(within(table()).getByText('Aqualish')).toBeInTheDocument();
        expect(screen.getByLabelText('1 of 3 species shown')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
        expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
        unmount();
        render(<SpeciesPage />);
        expect(within(table()).queryByText('Bothan')).toBeNull();
        fireEvent.click(within(screen.getByRole('list', { name: 'Active filters' })).getByRole('button', { name: /^Remove Features: Has sub-species/ }));
        expect(within(table()).getByText('Bothan')).toBeInTheDocument();
    });

    it('keeps a saved default for Reset to default', () => {
        render(<SpeciesPage />);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Features: Has sub-species' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save as default' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
        expect(within(screen.getByRole('table', { name: 'Species' })).getByText('Bothan')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to default' }));
        expect(within(screen.getByRole('table', { name: 'Species' })).queryByText('Bothan')).toBeNull();
    });

    it('ignores saved filters that are gone from the data, and shows a species from a book added later', () => {
        const homebrew: Species = { ...humanSpecies, key: 'BREW', name: 'Homebrew', sources: ['Book of Spies - p. 2'], skillModifiers: [{ key: 'BREWING', rankStart: 1 }] };
        const read = vi.mocked(useCachedData).getMockImplementation()!;
        const showSpecies = (list: Species[]) => {
            vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => url === SPECIES_API_KEY
                ? { data: list as T, loading: false, error: null } : read(url) as ReturnType<typeof useCachedData<T>>);
            return render(<SpeciesPage />);
        };
        const { unmount } = showSpecies([homebrew, bothan]);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        fireEvent.click(screen.getByRole('button', { name: 'Free skill ranks: BREWING' }));
        expect(screen.getByLabelText('1 of 2 species shown')).toBeInTheDocument();
        unmount();
        showSpecies([bothan, aqualish]);
        expect(screen.getByLabelText('2 of 2 species shown')).toBeInTheDocument();
    });

    it('limits starting XP with the slider and shows the range as a removable chip', () => {
        render(<SpeciesPage />);
        const table = () => screen.getByRole('table', { name: 'Species' });
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        fireEvent.change(within(dialog).getByRole('slider', { name: 'Highest Starting XP' }), { target: { value: '100' } });
        expect(within(table()).queryByText('Human')).toBeNull();
        expect(within(table()).getByText('Bothan')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
        const chip = within(screen.getByRole('list', { name: 'Active filters' })).getByRole('button', { name: /^Remove Starting XP from 100 to 100/ });
        fireEvent.click(chip);
        expect(within(table()).getByText('Human')).toBeInTheDocument();
    });
});
