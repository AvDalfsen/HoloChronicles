import { describe, expect, it } from 'vitest';
import { matchesFilters } from '@/lib/filters';
import { speciesFilterDefault, speciesFilterGroups } from '@/pages/character/speciesFilters';
import type { Species } from '@/types/species';
import { humanSpecies } from '../../fixtures/character';

describe('species filters', () => {
    it('selects the official books by default and leaves unofficial content to opt into', () => {
        const official: Species = { ...humanSpecies, key: 'OFF', name: 'Official', sources: ['Far Horizons - p. 1'] };
        const unofficial: Species = { ...humanSpecies, key: 'UNO', name: 'Unofficial', sources: ['Unofficial Species Menagerie - p. 3'] };
        const groups = speciesFilterGroups([official, unofficial], []);
        const state = speciesFilterDefault(groups);
        expect(Object.keys(state.source.chips)).toEqual(['Far Horizons']);
        expect([official, unofficial].filter(item => matchesFilters(item, groups, state)).map(item => item.name)).toEqual(['Official']);
    });
});
