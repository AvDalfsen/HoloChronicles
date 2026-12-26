// List filters in the style of 5etools: each group offers chips that are ignored, required (include) or ruled out
// (exclude). Within a group, included chips combine with OR (any of them) or AND (all of them); excluded chips always
// rule an item out. Groups combine with AND. Pure functions, so pages and tests can use them without React.

export type ChipState = 'include' | 'exclude';
export type Combine = 'or' | 'and';

export interface FilterOption {
    value: string;
    label: string;
    /** A shorter name for the row of active chips, such as a book's abbreviation. */
    short?: string;
    /** A heading the dialog groups options under, such as a book's product line. */
    category?: string;
    /** A short note the dialog marks the chip with, such as "Force talent". */
    tag?: string;
}

export interface FilterGroup<T> {
    key: string;
    label: string;
    options: FilterOption[];
    /** The values an item has in this group. */
    values: (item: T) => readonly string[];
    /** 'row' groups are drawn compactly, one per line with the label in front (characteristics). */
    layout?: 'chips' | 'row';
    /** Groups drawn together under one heading. */
    section?: string;
    /**
     * Offer an "All" button that requires every option, and "All" and "None" per category (books, where all are selected
     * by default). Other groups with categories, such as talents, only offer "Only" per category.
     */
    selectAll?: boolean;
    /** A two-handled slider next to the chips, for numbers such as starting XP. */
    range?: FilterRange<T>;
    /** Draw required chips in the main blue (books); other groups use a lighter blue so the two read apart. */
    primary?: boolean;
}

export interface FilterRange<T> {
    min: number;
    max: number;
    step: number;
    /** The numbers an item has; it matches when any of them lies in the chosen range. */
    numbers: (item: T) => readonly number[];
    /** Two fields to type in instead of a slider, for numbers that are too far apart for one, such as prices. */
    fields?: boolean;
    /** What to know about these numbers, such as what's already counted in them. */
    hint?: string;
}

export interface GroupState {
    chips: Record<string, ChipState>;
    combine: Combine;
    /** The slider's chosen bounds, both inclusive; absent when the slider spans everything. */
    range?: [number, number];
}

export type FilterState = Record<string, GroupState>;

export const EMPTY_GROUP: GroupState = { chips: {}, combine: 'or' };

export function groupState(state: FilterState, key: string): GroupState {
    return state[key] ?? EMPTY_GROUP;
}

/** Ignored, then included, then excluded, then ignored again. */
export function nextChipState(current: ChipState | undefined): ChipState | undefined {
    return current === undefined ? 'include' : current === 'include' ? 'exclude' : undefined;
}

export function setChip(state: FilterState, key: string, value: string, chip: ChipState | undefined): FilterState {
    const group = groupState(state, key);
    const chips = { ...group.chips };
    if (chip) chips[value] = chip;
    else delete chips[value];
    return { ...state, [key]: { ...group, chips } };
}

export function setCombine(state: FilterState, key: string, combine: Combine): FilterState {
    return { ...state, [key]: { ...groupState(state, key), combine } };
}

export function clearGroup(state: FilterState, key: string): FilterState {
    return { ...state, [key]: { combine: groupState(state, key).combine, chips: {} } };
}

/** A bound at the end of the scale is saved as this, so it stays open when the data, or the scale, changes. */
const OPEN = Number.MAX_SAFE_INTEGER;

/** The bounds to show: null for a side without a limit. */
export function rangeBounds<T>(group: FilterGroup<T>, state: GroupState): [number | null, number | null] {
    const [low, high] = state.range ?? [-OPEN, OPEN];
    return [group.range && low > group.range.min ? low : null, group.range && high < group.range.max ? high : null];
}

/** The chosen range in words, such as "up to 500". */
export function rangeText<T>(group: FilterGroup<T>, state: GroupState): string {
    const [low, high] = rangeBounds(group, state).map(bound => bound?.toLocaleString('en'));
    if (low === undefined) return `up to ${high}`;
    if (high === undefined) return `from ${low}`;
    return low === high ? low : `${low}–${high}`;
}

/** Sets a slider's bounds; bounds that span the whole scale remove the limit. */
export function setRange<T>(state: FilterState, group: FilterGroup<T>, range: [number, number] | undefined): FilterState {
    const current = { ...groupState(state, group.key) };
    if (!range || !group.range || (range[0] <= group.range.min && range[1] >= group.range.max)) delete current.range;
    else {
        const low = Math.min(range[0], range[1]), high = Math.max(range[0], range[1]);
        current.range = [low <= group.range.min ? -OPEN : low, high >= group.range.max ? OPEN : high];
    }
    return { ...state, [group.key]: current };
}

/** Every option of a group required: the default for book filters, so ruling a book out is one click. */
export function includeAll<T>(group: FilterGroup<T>): GroupState {
    return { combine: 'or', chips: Object.fromEntries(group.options.map(option => [option.value, 'include' as const])) };
}

export function activeChipCount(state: FilterState): number {
    return Object.values(state).reduce((sum, group) => sum + Object.keys(group.chips).length + (group.range ? 1 : 0), 0);
}

export function matchesGroup<T>(item: T, group: FilterGroup<T>, state: GroupState): boolean {
    if (group.range && state.range) {
        const [low, high] = state.range;
        if (!group.range.numbers(item).some(value => value >= low && value <= high)) return false;
    }
    const chips = Object.entries(state.chips);
    // A group that starts with everything selected (the books) shows nothing once nothing is selected.
    if (chips.length === 0) return !group.selectAll;
    const values = new Set(group.values(item));
    if (chips.some(([value, chip]) => chip === 'exclude' && values.has(value))) return false;
    const included = chips.filter(([, chip]) => chip === 'include').map(([value]) => value);
    if (included.length === 0) return !group.selectAll;
    return state.combine === 'and' ? included.every(value => values.has(value)) : included.some(value => values.has(value));
}

export function matchesFilters<T>(item: T, groups: readonly FilterGroup<T>[], state: FilterState): boolean {
    return groups.every(group => matchesGroup(item, group, groupState(state, group.key)));
}

/** Options from the values the items actually have, sorted by label unless an order is given. */
export function optionsFrom<T>(items: readonly T[], values: (item: T) => readonly string[], label: (value: string) => string = value => value,
    compare?: (a: string, b: string) => number): FilterOption[] {
    const all = [...new Set(items.flatMap(values))];
    all.sort(compare ?? ((a, b) => label(a).localeCompare(label(b))));
    return all.map(value => ({ value, label: label(value) }));
}

/** Drops chips whose option no longer exists, for example after the data changed. */
export function pruneState<T>(state: FilterState, groups: readonly FilterGroup<T>[]): FilterState {
    const pruned: FilterState = {};
    for (const group of groups) {
        const current = state[group.key];
        if (!current) continue;
        const known = new Set(group.options.map(option => option.value));
        pruned[group.key] = { combine: current.combine, chips: Object.fromEntries(Object.entries(current.chips).filter(([value]) => known.has(value))) };
        if (current.range && group.range) pruned[group.key].range = current.range;
    }
    return pruned;
}

/**
 * Filters as they are saved. A group that starts with everything selected (the books) only keeps its differences from
 * the page's default, with 'off' for an option that was switched off. An option added to the data later then follows
 * the default instead of staying hidden.
 */
export type SavedFilterState = Record<string, Omit<GroupState, 'chips'> & { chips: Record<string, ChipState | 'off'> }>;

export function toSavedFilters<T>(state: FilterState, groups: readonly FilterGroup<T>[], pageDefault: FilterState): SavedFilterState {
    const saved: SavedFilterState = pruneState(state, groups);
    for (const group of groups.filter(item => item.selectAll)) {
        const current = groupState(state, group.key);
        const initial = groupState(pageDefault, group.key).chips;
        const changed = group.options.filter(({ value }) => current.chips[value] !== initial[value]);
        saved[group.key] = { ...current, chips: Object.fromEntries(changed.map(({ value }) => [value, current.chips[value] ?? 'off'])) };
    }
    return saved;
}

/** The saved filters for the current data, without the chips whose option no longer exists. */
export function fromSavedFilters<T>(saved: SavedFilterState, groups: readonly FilterGroup<T>[], pageDefault: FilterState): FilterState {
    const state: FilterState = {};
    for (const group of groups) {
        const current = saved[group.key];
        const initial = group.selectAll ? groupState(pageDefault, group.key) : EMPTY_GROUP;
        const chips = Object.entries({ ...initial.chips, ...current?.chips })
            .filter((entry): entry is [string, ChipState] => entry[1] !== 'off');
        state[group.key] = { ...initial, ...current, chips: Object.fromEntries(chips) };
    }
    return pruneState(state, groups);
}
