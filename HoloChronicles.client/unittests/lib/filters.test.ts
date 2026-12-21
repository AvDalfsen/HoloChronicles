import { describe, expect, it } from 'vitest';
import {
    activeChipCount, clearGroup, includeAll, matchesFilters, nextChipState, optionsFrom, pruneState, setChip, setCombine, setRange, type FilterGroup, type FilterState,
} from '@/lib/filters';

interface Item { name: string; tags: string[] }
const items: Item[] = [{ name: 'a', tags: ['x', 'y'] }, { name: 'b', tags: ['y'] }, { name: 'c', tags: ['z'] }];
const tags: FilterGroup<Item> = { key: 'tags', label: 'Tags', options: optionsFrom(items, item => item.tags), values: item => item.tags };
const names = (state: FilterState) => items.filter(item => matchesFilters(item, [tags], state)).map(item => item.name);

describe('filters', () => {
    it('cycles a chip through required, ruled out and ignored', () => {
        expect(nextChipState(undefined)).toBe('include');
        expect(nextChipState('include')).toBe('exclude');
        expect(nextChipState('exclude')).toBeUndefined();
    });

    it('shows everything without chips, any required chip with OR, all of them with AND', () => {
        expect(names({})).toEqual(['a', 'b', 'c']);
        let state = setChip(setChip({}, 'tags', 'x', 'include'), 'tags', 'z', 'include');
        expect(names(state)).toEqual(['a', 'c']);
        state = setChip(setCombine({}, 'tags', 'and'), 'tags', 'x', 'include');
        state = setChip(state, 'tags', 'y', 'include');
        expect(names(state)).toEqual(['a']);
    });

    it('shows nothing from a select-all group once none of its chips is selected', () => {
        const books: FilterGroup<Item> = { ...tags, selectAll: true };
        const shown = (state: FilterState) => items.filter(item => matchesFilters(item, [books], state)).map(item => item.name);
        expect(shown({ tags: includeAll(books) })).toEqual(['a', 'b', 'c']);
        expect(shown(setChip({ tags: includeAll(books) }, 'tags', 'z', undefined))).toEqual(['a', 'b']);
        expect(shown({})).toEqual([]);
        expect(shown(setChip({}, 'tags', 'z', 'exclude'))).toEqual([]);
    });

    it('rules out items with an excluded chip, whatever else they have', () => {
        const state = setChip(setChip({}, 'tags', 'y', 'include'), 'tags', 'x', 'exclude');
        expect(names(state)).toEqual(['b']);
        expect(activeChipCount(state)).toBe(2);
        expect(names(clearGroup(state, 'tags'))).toEqual(['a', 'b', 'c']);
    });

    it('builds options from the data and forgets chips for options that are gone', () => {
        expect(tags.options.map(option => option.value)).toEqual(['x', 'y', 'z']);
        const state = setChip(setChip({}, 'tags', 'gone', 'include'), 'other', 'q', 'include');
        expect(pruneState(state, [tags])).toEqual({ tags: { combine: 'or', chips: {} } });
    });

    it('keeps items with a number inside the slider range, and drops the limit when it spans everything', () => {
        interface Priced { name: string; xp: number[] }
        const priced: Priced[] = [{ name: 'a', xp: [80] }, { name: 'b', xp: [100] }, { name: 'c', xp: [90, 120] }];
        const xp: FilterGroup<Priced> = { key: 'xp', label: 'XP', options: [], values: () => [], range: { min: 80, max: 120, step: 5, numbers: item => item.xp } };
        const shown = (state: FilterState) => priced.filter(item => matchesFilters(item, [xp], state)).map(item => item.name);
        const state = setRange({}, xp, [85, 110]);
        expect(shown(state)).toEqual(['b', 'c']);
        expect(activeChipCount(state)).toBe(1);
        expect(setRange(state, xp, [80, 120]).xp.range).toBeUndefined();
        expect(setRange({}, xp, [110, 90]).xp.range).toEqual([90, 110]);
        expect(clearGroup(state, 'xp').xp.range).toBeUndefined();
    });
});
