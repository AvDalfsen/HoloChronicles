import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Skills from '@/pages/character/skills';
import { useCharacterStore } from '@/stores/characterStore';
import { useDiceStore } from '@/stores/diceStore';
import { useCachedData, CAREERS_API_KEY, CHARACTERISTICS_API, SKILLS_API_KEY, SPECIES_API_KEY } from '@/pages/utils/fetcher';
import type { Skill } from '@/types/skill';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const skill = (key: string, name: string, charKey: string, typeValue: string): Skill =>
    ({ key, name, charKey, typeValue, description: `${name} covers things.`, sources: [] } as Skill);
const skills = [
    skill('ATHL', 'Athletics', 'BR', 'stGeneral'),
    skill('CHARM', 'Charm', 'PR', 'stGeneral'),
    skill('BRAWL', 'Brawl', 'BR', 'stCombat'),
    skill('LORE', 'Lore', 'INT', 'stKnowledge'),
];

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: 'CAREER' });
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: ({
            [SKILLS_API_KEY]: skills,
            [CAREERS_API_KEY]: skillDefinitions.careers,
            [SPECIES_API_KEY]: [humanSpecies],
            [CHARACTERISTICS_API]: [{ key: 'BR', name: 'Brawn', description: 'Brawn is strength.' }, { key: 'WIL', name: 'Willpower' }],
        } as Record<string, unknown>)[url] ?? [] as T,
        loading: false, error: null,
    }));
});

describe('skills page layout', () => {
    it('groups skills as General, Social, Combat and Knowledge, and marks career skills', () => {
        render(<Skills />);
        expect(within(screen.getByRole('table', { name: 'Social skills' })).getByText('Charm')).toBeInTheDocument();
        expect(within(screen.getByRole('table', { name: 'General skills' })).queryByText('Charm')).not.toBeInTheDocument();
        expect(within(screen.getByRole('table', { name: 'Combat skills' })).getByText('Brawl')).toBeInTheDocument();
        expect(within(screen.getByRole('table', { name: 'Knowledge skills' })).getByText('Lore')).toBeInTheDocument();
        const athletics = screen.getByRole('button', { name: 'Increase Athletics' }).closest('tr')!;
        expect(within(athletics).getByLabelText('Career skill')).toBeInTheDocument();
    });

    it('can show only career skills, and shows a skill\'s description on hover', () => {
        render(<Skills />);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Only career skills' }));
        expect(screen.queryByRole('table', { name: 'Social skills' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Increase Athletics' })).toBeInTheDocument();
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'About Athletics' }).parentElement!);
        expect(screen.getByRole('tooltip')).toHaveTextContent('Athletics covers things.');
    });
});

describe('rolling a skill', () => {
    it('opens the roll panel with the skill\'s own dice, at Average difficulty', () => {
        render(<Skills />);
        fireEvent.click(screen.getByRole('button', { name: 'Roll Brawl' }));
        const { request, pool } = useDiceStore.getState();
        expect(request?.label).toBe('Brawl');
        expect(pool).toMatchObject({ ability: 2, proficiency: 0, difficulty: 2 });
    });
});

describe('ranks from gear', () => {
    it('marks a skill rank from gear after the trained ranks', () => {
        useCharacterStore.getState().updateCharacter({ skills: [{ key: 'ATHL', rank: { purchasedRanks: 1, gearRanks: 1 } }] });
        render(<Skills />);
        expect(screen.getByTitle('Trained rank 1: 1 bought, +1 from gear').querySelectorAll('.rank-pip-gear')).toHaveLength(1);
        expect(screen.getByLabelText('Athletics total ranks')).toHaveTextContent('2');
        expect(screen.getByText('from gear')).toBeInTheDocument();
    });
});

describe('cybernetics', () => {
    it('marks a cybernetic bonus in its own box instead of a rank box', () => {
        useCharacterStore.getState().updateCharacter({ skills: [{ key: 'ATHL', rank: { purchasedRanks: 1, cyberRanks: 1 } }] });
        const character = useCharacterStore.getState().character;
        useCharacterStore.getState().updateCharacter({ experience: { ...character.experience, usedExperience: 5 },
            characteristics: { ...character.characteristics, brawn: { ...character.characteristics.brawn, cybernetics: 1 } } });
        render(<Skills />);
        const cyberPips = screen.getByRole('img', { name: 'Athletics: +1 from cybernetics' });
        expect(cyberPips.querySelectorAll('.rank-pip-cyber')).toHaveLength(1);
        // Out of the flow, so the buttons stay in line with those of the other skills.
        expect(cyberPips).toHaveClass('absolute');
        expect(screen.queryByRole('img', { name: /^Brawl: / })).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Brawn: +1 from cybernetics' })).toHaveClass('char-cyber-badge');
        expect(screen.getByLabelText('Brawn total')).toHaveClass('char-medallion-cyber');
        expect(screen.queryByRole('img', { name: /^Agility: \+/ })).not.toBeInTheDocument();
        const row = screen.getByRole('button', { name: 'Increase Athletics' }).closest('tr')!;
        expect(row.querySelectorAll('.rank-pip-bought')).toHaveLength(1);
        expect(within(row).getByLabelText('Athletics total ranks')).toHaveTextContent('2');
    });
});

describe('characteristics on the skills page', () => {
    it('buys a characteristic, shows it in the dice pools and highlights its skills', () => {
        render(<Skills />);
        const strip = screen.getByRole('region', { name: 'Characteristics' });
        const brawn = within(strip).getByRole('group', { name: 'Brawn' });
        expect(within(brawn).getByText('Next: 30 XP')).toBeInTheDocument();
        fireEvent.click(within(brawn).getByRole('button', { name: 'Increase Brawn' }));
        expect(within(brawn).getByLabelText('Brawn total')).toHaveTextContent('3');
        expect(screen.getByRole('img', { name: 'Brawl dice pool: 0 proficiency, 3 ability' })).toBeInTheDocument();
        fireEvent.mouseEnter(brawn);
        const brawlRow = screen.getByRole('button', { name: 'Increase Brawl' }).closest('tr')!;
        const loreRow = screen.getByRole('button', { name: 'Increase Lore' }).closest('tr')!;
        expect(brawlRow).toHaveClass('skill-row-highlight');
        expect(loreRow).not.toHaveClass('skill-row-highlight');
        fireEvent.mouseLeave(brawn);
        expect(brawlRow).not.toHaveClass('skill-row-highlight');
    });

    it('tells what else Brawn and Willpower raise', () => {
        render(<Skills />);
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'About Brawn' }));
        expect(screen.getByRole('tooltip')).toHaveTextContent('Also raises soak. Its rating at character creation adds to wound threshold.');
    });
});
