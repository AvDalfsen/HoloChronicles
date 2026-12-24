import type { ComponentType } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Careers from '@/pages/character/careers';
import Specializations from '@/pages/character/specializations';
import Talents from '@/pages/character/talents';
import { useCachedData, CAREERS_API_KEY, SKILLS_API_KEY, SPECIALIZATIONS_API_KEY, SPECIES_API_KEY } from '@/pages/utils/fetcher';
import { useCharacterStore } from '@/stores/characterStore';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const [career] = skillDefinitions.careers;
const [specialization] = skillDefinitions.specializations;
const second = { ...specialization, key: 'SECOND', name: 'Second specialization', universal: true };

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn(); // jsdom doesn't have it
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ career: career.key, specializations: [specialization.key] });
    const data: Record<string, unknown> = {
        [CAREERS_API_KEY]: [career, { ...career, key: 'OTHER', name: 'Second career' }],
        [SKILLS_API_KEY]: skillDefinitions.skills, [SPECIALIZATIONS_API_KEY]: [specialization, second], [SPECIES_API_KEY]: [humanSpecies],
    };
    vi.mocked(useCachedData).mockImplementation(<T,>(url: string) => ({ data: (data[url] ?? []) as T, loading: false, error: null }));
});

it.each<[string, ComponentType, string]>([
    ['careers', Careers, 'Second career'], ['specializations', Specializations, 'Second specialization'], ['talents', Talents, 'Second specialization'],
])('the arrow keys go through the list on the %s page, starting from the character\'s own', (_, Page, next) => {
    render(<MemoryRouter><Page /></MemoryRouter>);
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    expect(screen.getByText(next, { selector: 'td' }).closest('tr')).toHaveClass('table-row-selected');
});
