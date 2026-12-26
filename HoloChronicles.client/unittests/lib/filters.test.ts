import { describe, expect, it } from 'vitest';
import {
    activeChipCount, clearGroup, fromSavedFilters, includeAll, matchesFilters, nextChipState, optionsFrom, pruneState, rangeText, setChip, setCombine, setRange, toSavedFilters, type FilterGroup, type FilterState,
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

    it('keeps a side without a limit open when the scale grows, also after saving', () => {
        const scale = (max: number): FilterGroup<number> => ({ key: 'damage', label: 'Damage', options: [], values: () => [], range: { min: 0, max, step: 1, numbers: item => [item] } });
        const saved = JSON.parse(JSON.stringify(setRange({}, scale(10), [5, 10]))) as FilterState;
        expect(rangeText(scale(20), saved.damage)).toBe('from 5');
        expect([4, 5, 20].map(item => matchesFilters(item, [scale(20)], saved))).toEqual([false, true, true]);
        expect(rangeText(scale(20), setRange({}, scale(20), [0, 5]).damage)).toBe('up to 5');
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

describe('saved filters', () => {
    const books = (...keys: string[]): FilterGroup<Item> => ({ ...tags, key: 'books', selectAll: true, options: keys.map(value => ({ value, label: value })) });
    // As on the pages: every book is on by default, except unofficial ones.
    const initial = (group: FilterGroup<Item>): FilterState =>
        ({ books: { combine: 'or', chips: Object.fromEntries(group.options.filter(option => option.value !== 'unofficial').map(option => [option.value, 'include' as const])) } });
    const reopen = (state: FilterState, before: FilterGroup<Item>, after: FilterGroup<Item>) =>
        fromSavedFilters(JSON.parse(JSON.stringify(toSavedFilters(state, [before], initial(before)))), [after], initial(after)).books.chips;

    it('restores what was saved while the data stays the same', () => {
        const group = books('x', 'y', 'z', 'unofficial');
        const xp: FilterGroup<Item> = { key: 'xp', label: 'XP', options: [], values: () => [], range: { min: 80, max: 120, step: 5, numbers: () => [100] } };
        let state = setChip(setChip(setChip(initial(group), 'books', 'x', undefined), 'books', 'y', 'exclude'), 'books', 'unofficial', 'include');
        state = setRange(setCombine(setChip(state, 'tags', 'x', 'exclude'), 'tags', 'and'), xp, [85, 110]);
        const groups = [group, tags, xp];
        expect(fromSavedFilters(toSavedFilters(state, groups, initial(group)), groups, initial(group))).toEqual(state);
    });

    it('selects a book added later, but not an unofficial one, and keeps the others switched off', () => {
        const before = books('x', 'y');
        expect(reopen(setChip(initial(before), 'books', 'y', undefined), before, books('x', 'y', 'new', 'unofficial'))).toEqual({ x: 'include', new: 'include' });
    });

    it('shows the new books when none of the saved ones exist any more', () => {
        const before = books('x', 'y');
        expect(reopen(setChip(initial(before), 'books', 'y', undefined), before, books('p', 'q'))).toEqual({ p: 'include', q: 'include' });
    });

    it('ignores a required chip whose option is gone', () => {
        const homebrew: FilterGroup<Item> = { ...tags, options: [...tags.options, { value: 'gone', label: 'Gone' }] };
        const saved = toSavedFilters(setChip(setChip(setCombine({}, 'tags', 'and'), 'tags', 'gone', 'include'), 'tags', 'y', 'include'), [homebrew], {});
        expect(names(fromSavedFilters(saved, [homebrew], {}))).toEqual([]);
        expect(names(fromSavedFilters(saved, [tags], {}))).toEqual(['a', 'b']);
    });
});
