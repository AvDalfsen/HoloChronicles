import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Specializations from '@/pages/character/specializations';
import { useCharacterStore } from '@/stores/characterStore';
import {
    useCachedData, CAREERS_API_KEY, SKILLS_API_KEY, SPECIALIZATIONS_API_KEY, SPECIES_API_KEY, TALENTS_API_KEY,
} from '@/pages/utils/fetcher';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import type { Species } from '@/types/species';
import type { Talent } from '@/types/talent';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const link = (down: boolean, right = false) => ({ up: false, down, left: false, right });
const scout: Specialization = { key: 'SCOUT', name: 'Scout', description: 'Scouts scout.', careerSkills: ['ATHL', 'STEALTH'],
    sources: ['Edge of the Empire Core Rulebook - p. 90'], attributes: {}, talentRows: [
        { cost: 5, talents: ['GRIT', 'RAPID'], directions: [link(true, true), link(false)] },
        { cost: 10, talents: ['TOUGH', 'RAPID'], directions: [link(false), link(false)] },
    ] };
const slicer: Specialization = { ...scout, key: 'SLICER', name: 'Slicer', careerSkills: ['STEALTH'], sources: ['Edge of the Empire Core Rulebook - p. 100'] };
const exile: Specialization = { ...scout, key: 'EXILE', name: 'Force Exile', careerSkills: [], universal: true, attributes: { forceRating: 1 } };
const explorer: Career = { key: 'EXPLORER', name: 'Explorer', description: '', careerSkills: ['ATHL'], specializations: ['SCOUT'] };
const hacker: Career = { key: 'HACKER', name: 'Hacker', description: '', careerSkills: ['STEALTH'], specializations: ['SLICER'] };
const careers = [explorer, hacker];
const specializations = [scout, slicer, exile];
const talents = [
    { key: 'GRIT', name: 'Grit', description: 'Gain +1 strain threshold.', activationValue: 'taPassive', ranked: true, forceTalent: false },
    { key: 'RAPID', name: 'Rapid Recovery', description: 'Heal strain faster.', activationValue: 'taPassive', ranked: true, forceTalent: false },
    { key: 'TOUGH', name: 'Toughened', description: 'Gain +2 wound threshold.', activationValue: 'taPassive', ranked: true, forceTalent: false },
] as Talent[];
const droid: Species = { ...humanSpecies, key: 'DROID', name: 'Droid', noForceAbilities: true };
let species: Species[] = [humanSpecies];

beforeEach(() => {
    localStorage.clear();
    species = [humanSpecies];
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: 'EXPLORER', specializations: [] });
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: ({
            [CAREERS_API_KEY]: careers,
            [SKILLS_API_KEY]: skillDefinitions.skills,
            [SPECIALIZATIONS_API_KEY]: specializations,
            [SPECIES_API_KEY]: species,
            [TALENTS_API_KEY]: talents,
        } as Record<string, unknown>)[url] as T,
        loading: false, error: null,
    }));
});

const table = () => screen.getByRole('table', { name: 'Specializations' });
const card = () => screen.getByLabelText('Specialization details');
const show = (name: string) => fireEvent.click(within(table()).getByText(name));

describe('specializations page', () => {
    it('offers only the career\'s specializations until the starting one is chosen', () => {
        render(<Specializations />);
        expect(within(table()).queryByText('Slicer')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('Specialization details')).not.toBeInTheDocument();
        expect(screen.getByText(/Pick a specialization in the table/)).toBeInTheDocument();
        show('Scout');
        expect(screen.getByText(/Pick a specialization in the table/)).toBeInTheDocument();
        expect(within(card()).getByText('Not yours')).toBeInTheDocument();
        expect(within(card()).getByLabelText('Specialization at a glance')).toHaveTextContent('CostFreeas your starting one');
        expect(within(card()).getByText('2 free ranks once chosen.')).toBeInTheDocument();
        expect(within(card()).getByRole('checkbox', { name: 'Free starting-specialization rank in Athletics' })).toBeDisabled();
    });

    it('shows the starting specialization by default and lets its free ranks be picked', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['SCOUT'] });
        render(<Specializations />);
        expect(within(card()).getByText('Your starting specialization')).toBeInTheDocument();
        expect(screen.queryByText(/Pick a specialization in the table/)).not.toBeInTheDocument();
        fireEvent.click(within(card()).getByRole('checkbox', { name: 'Free starting-specialization rank in Athletics' }));
        expect(within(card()).getByText('1 of 2 free ranks left to pick')).toBeInTheDocument();
    });

    it('asks before a purchase removes a free species pick that becomes a career skill', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['EXILE'],
            speciesChoices: { options: [], nonCareerSkills: ['STEALTH'], optionSkills: [] },
            skills: [{ key: 'STEALTH', rank: { speciesRanks: 1 } }] });
        render(<Specializations />);
        show('Slicer');
        fireEvent.click(within(card()).getByRole('button', { name: 'Buy Slicer' }));
        const dialog = screen.getByRole('dialog', { name: 'Buy specialization' });
        expect(dialog).toHaveTextContent('This removes the free species rank in Stealth, because it becomes a career skill.');
        expect(dialog).toHaveTextContent('Slicer costs 30 XP.');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        expect(useCharacterStore.getState().character.specializations).toEqual(['EXILE']);

        fireEvent.click(within(card()).getByRole('button', { name: 'Buy Slicer' }));
        fireEvent.click(screen.getByRole('button', { name: 'Yes, buy it' }));
        expect(useCharacterStore.getState().character).toMatchObject({ specializations: ['EXILE', 'SLICER'],
            speciesChoices: { nonCareerSkills: [] }, experience: { usedExperience: 30 } });
    });

    it('groups other careers\' specializations by career and explains their extra cost', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['SCOUT'] });
        render(<Specializations />);
        expect(within(table()).getByText('Hacker specializations')).toBeInTheDocument();
        expect(within(table()).getByText('Universal Specializations')).toBeInTheDocument();
        show('Slicer');
        expect(within(card()).getByText('From the Hacker career.')).toBeInTheDocument();
        expect(within(card()).getByLabelText('Specialization at a glance')).toHaveTextContent('Cost30 XPincl. 10 outside your career');
        // Scout already made Stealth a career skill.
        expect(within(card()).getByText('Already a career skill')).toBeInTheDocument();
        expect(within(card()).getByLabelText('Specialization at a glance')).toHaveTextContent('New career skills0');
        expect(within(card()).queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('previews the talent tree with costs, links and descriptions on hover', () => {
        useCharacterStore.getState().updateCharacter({
            specializations: ['SCOUT'], talents: [{ specializationKey: 'SCOUT', talents: [{ key: 'GRIT', row: 0, col: 0 }] }],
        });
        const { container } = render(<Specializations />);
        const tree = within(card()).getByRole('group', { name: 'Scout talent tree' });
        expect(within(tree).getAllByTitle('XP for each talent in this row').map(cost => cost.textContent)).toEqual(['5', '10']);
        expect(within(tree).getAllByRole('button', { name: 'Rapid Recovery' })).toHaveLength(2);
        expect(container.querySelectorAll('.talent-link-down')).toHaveLength(1);
        expect(container.querySelectorAll('.talent-link-across')).toHaveLength(1);
        expect(within(tree).getByRole('button', { name: 'Grit' }).closest('.talent-preview')).toHaveClass('talent-preview-owned');
        fireEvent.mouseEnter(within(tree).getByRole('button', { name: 'Toughened' }).parentElement!);
        expect(screen.getByRole('tooltip')).toHaveTextContent('Gain +2 wound threshold.');
    });

    it('warns when the species can never use a Force specialization', () => {
        species = [droid];
        useCharacterStore.getState().updateCharacter({ specializations: ['SCOUT'], species: 'DROID' });
        render(<Specializations />);
        show('Force Exile');
        expect(within(card()).getByText('This specialization adds no career skills.')).toBeInTheDocument();
        expect(within(card()).getByText('Universal: open to every career at the normal price.')).toBeInTheDocument();
        expect(screen.getByRole('note')).toHaveTextContent('Your species (Droid) cannot become Force-sensitive');
    });

    it('filters other specializations by career skill and finds them by talent, never hiding your own', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['SCOUT'] });
        render(<Specializations />);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Career skills: Stealth' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Close filters' }));
        expect(within(table()).getByText('Slicer')).toBeInTheDocument();
        expect(within(table()).queryByText('Force Exile')).not.toBeInTheDocument();
        expect(within(table()).getByText('Scout')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Remove Career skills: Stealth (required)' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
        fireEvent.change(screen.getByRole('searchbox', { name: 'Find a specialization' }), { target: { value: 'toughened' } });
        expect(within(table()).getByText('Slicer')).toBeInTheDocument();
        expect(within(table()).getByText('Force Exile')).toBeInTheDocument();
        fireEvent.change(screen.getByRole('searchbox', { name: 'Find a specialization' }), { target: { value: 'nothing like this' } });
        expect(within(table()).getByText('Scout')).toBeInTheDocument();
        expect(screen.getByText('No other specializations match your search and filters.')).toBeInTheDocument();
    });

    it('finds filter chips by part of their name', () => {
        render(<Specializations />);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog', { name: 'Filters' });
        fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Find a filter' }), { target: { value: 'rap' } });
        expect(within(dialog).getByRole('button', { name: 'Talents: Rapid Recovery' })).toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: 'Talents: Grit' })).not.toBeInTheDocument();
        expect(within(dialog).queryByRole('group', { name: 'Career skills' })).not.toBeInTheDocument();
        fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Find a filter' }), { target: { value: 'zzz' } });
        expect(within(dialog).getByText('No filters match "zzz".')).toBeInTheDocument();
    });
});
