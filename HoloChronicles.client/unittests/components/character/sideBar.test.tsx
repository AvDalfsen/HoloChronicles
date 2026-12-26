import { beforeEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '@/components/character/sideBar';
import { useCachedData } from '@/pages/utils/fetcher';
import { useCharacterStore } from '@/stores/characterStore';
import { humanSpecies } from '../../fixtures/character';
import { equipmentDefinitions } from '../../fixtures/equipment';

vi.mock('@/pages/utils/equipmentData', () => ({ useEquipmentData: () => ({ data: equipmentDefinitions, loading: false, error: null, retry: vi.fn() }) }));
vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    vi.mocked(useCachedData).mockReturnValue({ data: [humanSpecies], loading: false, error: null, retry: vi.fn() } as never);
});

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

describe('credits and encumbrance', () => {
    it('shows both, and follows what the character buys', () => {
        useCharacterStore.getState().updateCharacter({ credits: 1200 });
        render(<MemoryRouter><Sidebar /></MemoryRouter>);
        const value = (label: string) => screen.getByText(label).nextElementSibling!.textContent;
        const before = value('Encumbrance');
        expect(before).toMatch(/^0\/\d+$/);
        act(() => { useCharacterStore.getState().changeEquipment({ type: 'add', kind: 'weapon', key: 'CLUB', count: 1, price: 25 }, equipmentDefinitions); });
        expect([value('Encumbrance'), value('Credits')]).toEqual([before!.replace('0/', '2/'), '1,175']);
    });

    it('keeps Equipment marked while crafting', () => {
        render(<MemoryRouter initialEntries={['/character/build/equipment/craft']}><Sidebar /></MemoryRouter>);
        expect(screen.getByRole('link', { name: 'Equipment' })).toHaveAttribute('aria-current', 'page');
    });
});
