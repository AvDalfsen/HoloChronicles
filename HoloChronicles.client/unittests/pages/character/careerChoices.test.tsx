import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import Careers from '@/pages/character/careers';
import Specializations from '@/pages/character/specializations';
import TalentSheet from '@/pages/utils/talentSheet';
import { useCharacterStore } from '@/stores/characterStore';
import { useCachedData, SKILLS_API_KEY, CAREERS_API_KEY, SPECIES_CACHE_KEY } from '@/pages/utils/fetcher';
import { setCachedData } from '@/api/cache';
import { choiceCharacter, choiceDefinitions } from '../../fixtures/characterChoices';
import { humanSpecies } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));
let definitions = choiceDefinitions();
beforeEach(() => {
    localStorage.clear();
    void setCachedData(SPECIES_CACHE_KEY, [humanSpecies]);
    useCharacterStore.setState({ character: choiceCharacter() });
    definitions = choiceDefinitions();
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({
        data: (url === SKILLS_API_KEY ? definitions.skills : url === CAREERS_API_KEY ? definitions.careers : definitions.specializations) as T,
        loading: false, error: null,
    }));
});

function selectRow(table: string, name: string) { fireEvent.click(within(screen.getByRole('table', { name: table })).getByText(name)); }
function requestCareerChange() {
    selectRow('Careers', 'Other career');
    fireEvent.click(screen.getByRole('button', { name: 'Select Other career' }));
}

describe('career choice screens', () => {
    it('derives remaining choices from an explicit allowance and enables a choice again after deselection', () => {
        render(<Careers />);
        for (const name of ['Athletics', 'COOL', 'VIGIL']) fireEvent.click(screen.getByRole('checkbox', { name: `Free career rank in ${name}` }));
        expect(screen.getByText('All 3 free ranks picked')).toBeInTheDocument();
        expect(screen.getByRole('checkbox', { name: 'Free career rank in Stealth' })).toBeDisabled();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Free career rank in Athletics' }));
        expect(screen.getByText('1 of 3 free ranks left to pick')).toBeInTheDocument();
        expect(screen.getByRole('checkbox', { name: 'Free career rank in Stealth' })).toBeEnabled();
    });

    it('previews an exact affected-rank refund, cancels without mutation, then applies atomically', () => {
        const store = useCharacterStore.getState();
        store.setFreeSkillChoice({ source: 'career', sourceKey: 'CAREER', skillKey: 'ATHL', selected: true }, definitions);
        store.adjustSkillPurchase('ATHL', 1, definitions);
        store.adjustSkillPurchase('PILOT', 1, definitions);
        const before = useCharacterStore.getState().character;
        render(<Careers />);
        requestCareerChange();
        expect(screen.getByRole('dialog')).toHaveTextContent('Undo 1 purchased Athletics rank and refund 10 XP.');
        expect(screen.getByRole('dialog')).not.toHaveTextContent('purchased PILOT');
        expect(useCharacterStore.getState().character).toBe(before);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(useCharacterStore.getState().character).toBe(before);
        requestCareerChange();
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(useCharacterStore.getState().character).toMatchObject({ career: 'OTHER', specializations: [], experience: { usedExperience: 10 }, xp: 100 });
        expect(useCharacterStore.getState().character.skills.find(skill => skill.key === 'PILOT')?.rank.purchasedRanks).toBe(1);
    });

    it.each(['character', 'definitions'] as const)('rejects confirmation if the %s changed after preview', change => {
        const view = render(<Careers />);
        requestCareerChange();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        if (change === 'character') act(() => useCharacterStore.getState().resetCharacter('New draft'));
        else { definitions = choiceDefinitions(); view.rerender(<Careers />); }
        const current = useCharacterStore.getState().character;
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(screen.getByRole('alert')).toHaveTextContent('changed while this confirmation was open');
        expect(useCharacterStore.getState().character).toBe(current);
    });

    it('shows the refund before adding a free grant to a previously purchased skill', () => {
        useCharacterStore.getState().adjustSkillPurchase('ATHL', 1, definitions);
        render(<Careers />);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Free career rank in Athletics' }));
        expect(screen.getByRole('dialog')).toHaveTextContent('refund 5 XP');
        expect(screen.getByRole('checkbox', { name: 'Free career rank in Athletics' })).not.toBeChecked();
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(screen.getByRole('checkbox', { name: 'Free career rank in Athletics' })).toBeChecked();
        expect(useCharacterStore.getState().character.experience.usedExperience).toBe(0);
    });

    it('allows browsing but no free specialization ranks until the starting choice is selected', () => {
        useCharacterStore.getState().updateCharacter({ specializations: [] });
        const before = useCharacterStore.getState().character;
        render(<Specializations />);
        selectRow('Specializations', 'Test specialization');
        const checkbox = screen.getByRole('checkbox', { name: 'Free starting-specialization rank in Stealth' });
        expect(checkbox).toBeDisabled();
        expect(useCharacterStore.getState().character).toBe(before);
        fireEvent.click(screen.getByRole('button', { name: 'Select Test specialization' }));
        expect(checkbox).toBeEnabled();
        fireEvent.click(checkbox);
        expect(checkbox).toBeChecked();
        expect(screen.getByText('1 of 2 free ranks left to pick')).toBeInTheDocument();
        expect(before.specializations).toEqual([]);
    });

    it('keeps paid additional specializations visible after starting-choice removal', () => {
        useCharacterStore.getState().updateCharacter({ specializations: ['SPEC', 'EXTRA'] });
        render(<Specializations />);
        selectRow('Specializations', 'Test specialization');
        fireEvent.click(screen.getByRole('button', { name: 'Remove Test specialization' }));
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(screen.getByText('Purchased Specializations')).toBeInTheDocument();
        expect(within(screen.getByRole('table', { name: 'Specializations' })).getByText('Additional specialization')).toBeInTheDocument();
        expect(useCharacterStore.getState().character.specializations).toEqual(['', 'EXTRA']);
    });

    it('blocks starting-tree removal when an owned box no longer matches the dataset', () => {
        useCharacterStore.getState().updateCharacter({ talents: [{ specializationKey: 'SPEC', talents: [{ key: 'MOVED', row: 1, col: 0 }] }] });
        const before = useCharacterStore.getState().character;
        render(<Specializations />);
        selectRow('Specializations', 'Test specialization');
        fireEvent.click(screen.getByRole('button', { name: 'Remove Test specialization' }));
        expect(screen.getByRole('alert')).toHaveTextContent('does not match its position');
        expect(useCharacterStore.getState().character).toBe(before);
    });

    it('charges and refunds dataset prices through purchase and starting-tree removal', () => {
        const spec = definitions.specializations[0];
        const talents = ['ROOT', 'T'].map(key => ({ key, name: key, description: '', ranked: false, forceTalent: false, juryRigged: false }));
        const view = render(<TalentSheet specialization={spec} talents={talents} />);
        fireEvent.click(screen.getByRole('button', { name: 'ROOT (5 XP, row 1, column 1)' }));
        fireEvent.click(screen.getByRole('button', { name: 'T (12 XP, row 2, column 1)' }));
        const character = useCharacterStore.getState().character;
        expect(character.experience.usedExperience).toBe(17);
        expect(character.talents[0].talents).toEqual([{ key: 'ROOT', row: 0, col: 0 }, { key: 'T', row: 1, col: 0 }]);
        view.unmount();
        render(<Specializations />);
        selectRow('Specializations', 'Test specialization');
        fireEvent.click(screen.getByRole('button', { name: 'Remove Test specialization' }));
        expect(screen.getByRole('dialog')).toHaveTextContent('Remove 2 talent purchases and refund 17 XP.');
        fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
        expect(useCharacterStore.getState().character).toMatchObject({ talents: [], experience: { usedExperience: 0 }, xp: 110 });
    });

    it('charges the displayed non-career specialization surcharge after browsing a universal specialization', () => {
        const outside = { ...definitions.specializations[0], key: 'OUTSIDE', name: 'Outside specialization' };
        definitions = { ...definitions, specializations: [...definitions.specializations, outside] };
        render(<Specializations />);
        selectRow('Specializations', 'Additional specialization');
        selectRow('Specializations', 'Outside specialization');
        const row = screen.getByRole('button', { name: 'Select Outside specialization' }).closest('tr')!;
        expect(within(row).getByText('30')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Select Outside specialization' }));
        expect(useCharacterStore.getState().character).toMatchObject({ specializations: ['SPEC', 'OUTSIDE'], experience: { usedExperience: 30 }, xp: 80 });
    });
});

describe('paid specialization sale', () => {
    function openSale() {
        const store = useCharacterStore.getState();
        store.changePaidSpecialization({ type: 'purchase', key: 'EXTRA' }, definitions);
        const { experience } = useCharacterStore.getState().character;
        store.updateCharacter({
            talents: [{ specializationKey: 'EXTRA', talents: [{ key: 'T', row: 1, col: 0 }] }],
            experience: { ...experience, usedExperience: 32 },
        });
        const view = render(<Specializations />);
        selectRow('Specializations', 'Additional specialization');
        fireEvent.click(screen.getByRole('button', { name: 'Remove Additional specialization' }));
        return view;
    }

    it('previews the tier and talent refund, and only writes on confirmation', () => {
        openSale();
        const before = useCharacterStore.getState().character;
        expect(screen.getByRole('dialog')).toHaveTextContent('Refund 32 XP, including 12 XP for talents.');
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        expect(useCharacterStore.getState().character).toBe(before);
        fireEvent.click(screen.getByRole('button', { name: 'Remove Additional specialization' }));
        fireEvent.click(screen.getByRole('button', { name: 'Yes, sell it' }));
        expect(useCharacterStore.getState().character).toMatchObject({
            specializations: ['SPEC'], talents: [], experience: { usedExperience: 0 }, xp: 110,
        });
    });

    it.each(['character', 'definitions'] as const)('rejects a preview after the %s changes', changed => {
        const view = openSale();
        if (changed === 'character') act(() => useCharacterStore.getState().updateCharacter({ name: 'Changed' }));
        else {
            definitions = { ...definitions, specializations: definitions.specializations.map(spec => spec.key === 'EXTRA'
                ? { ...spec, talentRows: spec.talentRows.map(row => ({ ...row, cost: 15 })) }
                : spec) };
            view.rerender(<Specializations />);
        }
        const before = useCharacterStore.getState().character;
        fireEvent.click(screen.getByRole('button', { name: 'Yes, sell it' }));
        expect(screen.getByRole('alert')).toHaveTextContent('changed while this confirmation was open');
        expect(useCharacterStore.getState().character).toBe(before);
    });

    it('rechecks available XP for consecutive store actions, even before any screen renders', () => {
        const store = useCharacterStore.getState();
        const extra = definitions.specializations[1];
        definitions = { ...definitions, specializations: [...definitions.specializations, { ...extra, key: 'SECOND' }] };
        store.updateCharacter({ experience: { ...store.character.experience, usedExperience: 90 } });
        expect(store.changePaidSpecialization({ type: 'purchase', key: 'EXTRA' }, definitions)).toMatchObject({ ok: true, xpChange: 20 });
        const before = useCharacterStore.getState().character;
        expect(store.changePaidSpecialization({ type: 'purchase', key: 'SECOND' }, definitions)).toMatchObject({ ok: false, code: 'insufficient-xp' });
        expect(useCharacterStore.getState().character).toBe(before);
    });
});
