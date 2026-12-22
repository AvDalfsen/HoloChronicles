import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Talents from '@/pages/character/talents';
import { useCharacterStore } from '@/stores/characterStore';
import { useCachedData, CAREERS_API_KEY, SPECIALIZATIONS_API_KEY, TALENTS_API_KEY } from '@/pages/utils/fetcher';
import type { Specialization } from '@/types/specialization';
import type { Talent } from '@/types/talent';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const talent = (key: string, name: string, activationValue = 'taPassive', forceTalent = false): Talent =>
    ({ key, name, description: name, ranked: false, forceTalent, juryRigged: false, activationValue });
const spec = (key: string, name: string, talentKey: string, universal = false): Specialization => ({
    key, name, description: '', careerSkills: [], sources: ['Edge of the Empire Core Rulebook'], attributes: {}, universal,
    talentRows: [{ cost: 5, talents: [talentKey], directions: [{ up: false, down: false, left: false, right: false }] }],
});
const specs = [spec('START', 'Starter', 'GRIT'), spec('SCOUT', 'Scout', 'PARRY'), spec('SAGE', 'Sage', 'REFLECT'), spec('RECRUIT', 'Recruit', 'GRIT', true)];
const talents = [talent('GRIT', 'Grit'), talent('PARRY', 'Parry', 'taIncidentalOOT'), talent('REFLECT', 'Reflect', 'taIncidentalOOT', true)];

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: 'CAREER', specializations: ['START'] });
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: ({
            [CAREERS_API_KEY]: [{ key: 'CAREER', name: 'Career', description: '', careerSkills: [], specializations: ['START', 'SCOUT'] }],
            [SPECIALIZATIONS_API_KEY]: specs,
            [TALENTS_API_KEY]: talents,
        } as Record<string, unknown>)[url] ?? [] as T,
        loading: false, error: null,
    }));
});

const list = () => screen.getByRole('table', { name: 'Specializations' });

describe('talents page specialization list', () => {
    it('always shows the purchased header, with a dash when there are none, and no column header', () => {
        render(<Talents />);
        expect(within(list()).getByText('Purchased Specializations')).toBeInTheDocument();
        expect(within(list()).getByLabelText('None')).toHaveTextContent('—');
        expect(within(list()).queryByRole('columnheader')).not.toBeInTheDocument();
    });

    it('searches other specializations by name or talent, but never hides the character\'s own', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['START', 'SAGE'] });
        render(<Talents />);
        fireEvent.change(screen.getByRole('searchbox', { name: 'Find a specialization' }), { target: { value: 'parry' } });
        expect(within(list()).getByText('Scout')).toBeInTheDocument();
        expect(within(list()).queryByText('Recruit')).not.toBeInTheDocument();
        expect(within(list()).getByText('Starter')).toBeInTheDocument();
        expect(within(list()).getByText('Sage')).toBeInTheDocument();
        expect(screen.getByLabelText('1 of 2 other specializations shown')).toBeInTheDocument();
    });

    it('offers the source, Force feature and talent filters, with talents sorted by activation', () => {
        render(<Talents />);
        fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('Source')).toBeInTheDocument();
        expect(within(dialog).getByRole('button', { name: 'Features: Has Force talents' })).toBeInTheDocument();
        expect(within(dialog).queryByText('Career skills')).not.toBeInTheDocument();
        expect(within(dialog).queryByText('No career skills')).not.toBeInTheDocument();
        const talentsGroup = within(dialog).getByRole('group', { name: 'Talents' });
        expect(within(within(talentsGroup).getByRole('group', { name: 'Passive' })).getByRole('button', { name: 'Talents: Grit' })).toBeInTheDocument();
        expect(within(talentsGroup).getByRole('button', { name: 'Only Passive' })).toBeInTheDocument();
        expect(within(talentsGroup).queryByRole('button', { name: 'Select all of Passive' })).not.toBeInTheDocument();
        expect(within(talentsGroup).queryByRole('button', { name: 'Clear Passive' })).not.toBeInTheDocument();
        expect(within(dialog).getAllByRole('button', { name: /^Select all of / }).length).toBeGreaterThan(0);
        const outOfTurn = within(talentsGroup).getByRole('group', { name: 'Incidental (out of turn)' });
        expect(within(outOfTurn).getByRole('button', { name: 'Talents: Parry' })).toBeInTheDocument();
        expect(within(outOfTurn).getByRole('button', { name: 'Talents: Reflect, Force talent' })).toBeInTheDocument();
    });
});
