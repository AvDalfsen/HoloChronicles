import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
    activeChipCount, clearGroup, includeAll, groupState, nextChipState, pruneState, setChip, setCombine, setRange,
    type ChipState, type FilterGroup, type FilterState,
} from '@/lib/filters';

// Filters in the style of 5etools: a pop-out dialog with every group, and a row of the active chips under the list's
// search bar, where a click removes a chip without opening the dialog.

interface StoredFilters {
    /** What the player has set; absent until they change something, so the default applies. */
    current?: FilterState;
    /** A default the player saved. */
    saved?: FilterState;
}

const storageKey = (page: string) => `HoloChroniclesFilters.${page}`;

function readStored(page: string): StoredFilters {
    try {
        return (JSON.parse(localStorage.getItem(storageKey(page)) ?? 'null') as StoredFilters | null) ?? {};
    } catch {
        return {};
    }
}

/**
 * Filter state for one page, kept between visits. The default is the one the player saved, or else the page's own
 * (the species page selects every book), which the page passes in once its data has loaded.
 */
export function usePersistentFilters(page: string) {
    const [stored, setStored] = useState<StoredFilters>(() => readStored(page));
    useEffect(() => {
        try {
            localStorage.setItem(storageKey(page), JSON.stringify(stored));
        } catch {
            // Storage full or unavailable: the filters still work for this visit.
        }
    }, [page, stored]);
    return {
        resolve: (pageDefault: FilterState): FilterState => stored.current ?? stored.saved ?? pageDefault,
        setState: (current: FilterState) => setStored(previous => ({ ...previous, current })),
        saveDefault: (current: FilterState) => setStored({ current, saved: current }),
        forgetSavedDefault: () => setStored(previous => ({ current: previous.current })),
        resetToDefault: () => setStored(previous => ({ saved: previous.saved })),
        hasSavedDefault: stored.saved !== undefined,
    };
}

const CHIP_CLASSES: Record<ChipState | 'none', string> = {
    none: 'border-gray-300 bg-white text-gray-800 hover:bg-gray-100',
    include: 'border-blue-700 bg-blue-600 text-white',
    exclude: 'border-red-700 bg-red-600 text-white line-through',
};
const SECONDARY_INCLUDE = 'border-sky-700 bg-sky-500 text-white';

function chipClasses<T>(group: FilterGroup<T>, chip: ChipState | undefined): string {
    return chip === 'include' && !group.primary ? SECONDARY_INCLUDE : CHIP_CLASSES[chip ?? 'none'];
}

const CHIP_HELP = 'Click to require, click again to rule out, a third time to ignore. Right-click rules out at once.';

function chipName<T>(group: FilterGroup<T>, label: string): string {
    return group.layout === 'row' ? `${group.label} ${label}` : label;
}

/** The active chips in one row. A click removes a chip. */
export function FilterSummary<T>({ groups, state, onChange }: { groups: readonly FilterGroup<T>[]; state: FilterState; onChange: (state: FilterState) => void }) {
    const current = pruneState(state, groups);
    const chips = groups.flatMap(group => group.options.flatMap(option => {
        const chip = groupState(current, group.key).chips[option.value];
        return chip ? [{ group, option, chip }] : [];
    }));
    const ranges = groups.flatMap(group => {
        const range = groupState(current, group.key).range;
        return group.range && range ? [{ group, range }] : [];
    });
    if (chips.length === 0 && ranges.length === 0) return null;
    return <div className="flex flex-wrap gap-1 p-2 border-b" role="list" aria-label="Active filters">
        {chips.map(({ group, option, chip }) => {
            const description = `${group.label}: ${option.label} (${chip === 'include' ? 'required' : 'ruled out'})`;
            return <span key={group.key + option.value} role="listitem">
                <button type="button" title={`${description}. Click to remove.`} aria-label={`Remove ${description}`}
                    className={`group relative border rounded px-1.5 py-0.5 text-xs ${chipClasses(group, chip)}`}
                    onClick={() => onChange(setChip(current, group.key, option.value, undefined))}>
                    {option.short ?? chipName(group, option.label)}
                    {/* On hover a cross covers the chip, so it is clear a click removes it; the chip keeps its size. */}
                    <span aria-hidden className="absolute inset-0 flex items-center justify-center rounded bg-gray-900/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <X className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                    </span>
                </button>
            </span>;
        })}
        {ranges.map(({ group, range }) => {
            const description = `${group.label} from ${range[0]} to ${range[1]}`;
            return <span key={group.key + '-range'} role="listitem">
                <button type="button" title={`${description}. Click to remove.`} aria-label={`Remove ${description}`}
                    className={`group relative border rounded px-1.5 py-0.5 text-xs ${SECONDARY_INCLUDE}`}
                    onClick={() => onChange(setRange(current, group, undefined))}>
                    {group.label} {range[0]}–{range[1]}
                    <span aria-hidden className="absolute inset-0 flex items-center justify-center rounded bg-gray-900/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <X className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                    </span>
                </button>
            </span>;
        })}
    </div>;
}

const THUMB = [
    'absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none',
    '[&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent',
    '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:cursor-pointer',
    '[&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full',
    '[&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-sky-600',
    '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3',
    '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-sky-600',
].join(' ');

/** Two handles on one track: everything between them matches. */
function RangeSlider<T>({ group, state, onChange }: { group: FilterGroup<T>; state: FilterState; onChange: (state: FilterState) => void }) {
    const scale = group.range!;
    const [low, high] = groupState(state, group.key).range ?? [scale.min, scale.max];
    const percent = (value: number) => ((value - scale.min) / Math.max(scale.max - scale.min, 1)) * 100;
    return <div className="flex items-center gap-3 pt-1">
        <span className="text-xs tabular-nums w-8 text-right">{low}</span>
        <div className="relative h-5 w-72">
            <div className="absolute top-1/2 -translate-y-1/2 h-1 w-full rounded bg-gray-200" />
            <div className="absolute top-1/2 -translate-y-1/2 h-1 rounded bg-sky-500" style={{ left: `${percent(low)}%`, right: `${100 - percent(high)}%` }} />
            <input type="range" aria-label={`Lowest ${group.label}`} className={THUMB} min={scale.min} max={scale.max} step={scale.step} value={low}
                // The lower handle goes on top at the far right, or it could not be dragged back once both handles meet there.
                style={{ zIndex: low >= scale.max - scale.step ? 2 : 1 }}
                onChange={event => onChange(setRange(state, group, [Math.min(Number(event.target.value), high), high]))} />
            <input type="range" aria-label={`Highest ${group.label}`} className={THUMB} min={scale.min} max={scale.max} step={scale.step} value={high}
                onChange={event => onChange(setRange(state, group, [low, Math.max(Number(event.target.value), low)]))} />
        </div>
        <span className="text-xs tabular-nums w-8">{high}</span>
    </div>;
}

interface FilterDialogProps<T> {
    groups: readonly FilterGroup<T>[];
    state: FilterState;
    onChange: (state: FilterState) => void;
    onClose: () => void;
    shown: number;
    total: number;
    hasSavedDefault: boolean;
    onSaveDefault: () => void;
    onForgetSavedDefault: () => void;
    onResetToDefault: () => void;
}

/** A group's options under their category headings, in the order the categories first appear. */
function categories<T>(group: FilterGroup<T>): [string, FilterGroup<T>['options']][] {
    const byCategory = new Map<string, FilterGroup<T>['options']>();
    for (const option of group.options) {
        const category = option.category ?? 'Other';
        byCategory.set(category, [...byCategory.get(category) ?? [], option]);
    }
    return [...byCategory];
}

function setChips(state: FilterState, key: string, values: string[], chip: ChipState | undefined): FilterState {
    return values.reduce((next, value) => setChip(next, key, value, chip), state);
}

/** Every filter group, in a dialog over the page. Changes apply at once. */
export function FilterDialog<T>({
    groups, state, onChange, onClose, shown, total, hasSavedDefault, onSaveDefault, onForgetSavedDefault, onResetToDefault,
}: FilterDialogProps<T>) {
    const current = pruneState(state, groups);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const chip = (group: FilterGroup<T>, value: string, label: string) => {
        const chipState = groupState(current, group.key).chips[value];
        return <button key={value} type="button" title={CHIP_HELP}
            aria-label={`${group.label}: ${label}${chipState ? ` (${chipState === 'include' ? 'required' : 'ruled out'})` : ''}`}
            className={`border rounded px-2 py-0.5 text-xs ${chipClasses(group, chipState)}`}
            onClick={() => onChange(setChip(current, group.key, value, nextChipState(chipState)))}
            onContextMenu={event => {
                event.preventDefault();
                onChange(setChip(current, group.key, value, chipState === 'exclude' ? undefined : 'exclude'));
            }}>
            {label}
        </button>;
    };

    const groupControls = (group: FilterGroup<T>, withCombine: boolean) => {
        const state = groupState(current, group.key);
        const allIncluded = group.options.every(option => state.chips[option.value] === 'include');
        return <div className="flex items-center gap-2 text-xs">
            {withCombine && <button type="button" className="border rounded px-1.5 py-0.5 text-gray-700"
                title="Whether an item needs any of the required chips or all of them"
                aria-label={`${group.label}: needs ${state.combine === 'or' ? 'any' : 'all'} of the required chips`}
                onClick={() => onChange(setCombine(current, group.key, state.combine === 'or' ? 'and' : 'or'))}>
                {state.combine === 'or' ? 'Any of' : 'All of'}
            </button>}
            {!allIncluded && group.selectAll && <button type="button" className="underline text-gray-600" aria-label={`Select all ${group.label}`}
                onClick={() => onChange({ ...current, [group.key]: { ...state, chips: Object.fromEntries(group.options.map(option => [option.value, 'include' as const])) } })}>
                All</button>}
            {(Object.keys(state.chips).length > 0 || state.range) && <button type="button" className="underline text-gray-600" aria-label={`Clear ${group.label}`}
                onClick={() => onChange(clearGroup(current, group.key))}>Clear</button>}
        </div>;
    };

    // Groups keep their order; consecutive groups of a section are drawn under one heading.
    const blocks: { section?: string; groups: FilterGroup<T>[] }[] = [];
    for (const group of groups) {
        const last = blocks[blocks.length - 1];
        if (group.section && last?.section === group.section) last.groups.push(group);
        else blocks.push({ section: group.section, groups: [group] });
    }

    return <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-6" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label="Filters" onClick={event => event.stopPropagation()}
            className="bg-white rounded-lg shadow-xl w-full max-w-[1400px] max-h-full flex flex-col text-sm">
            <div className="flex items-center gap-3 p-3 border-b">
                <h3 className="text-lg font-semibold">Filters</h3>
                <span className="text-xs text-gray-500" aria-live="polite">{shown} of {total} shown · {activeChipCount(current)} active</span>
                <span className="flex-1" />
                <button type="button" className="text-xs underline" title="Remove every filter; all books stay selected"
                    onClick={() => onChange(Object.fromEntries(groups.filter(group => group.selectAll).map(group => [group.key, includeAll(group)])))}>Clear all</button>
                <button type="button" className="text-xs underline" onClick={onResetToDefault}>Reset to default</button>
                <button type="button" className="text-xs underline" title="Use these filters as the default for this page" onClick={onSaveDefault}>Save as default</button>
                {hasSavedDefault && <button type="button" className="text-xs underline" title="Go back to the page's own default" onClick={onForgetSavedDefault}>Forget saved default</button>}
                <button type="button" aria-label="Close filters" onClick={onClose}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-3 space-y-4 overflow-auto">
                <p className="text-xs text-gray-500">{CHIP_HELP}</p>
                {blocks.map(block => block.section
                    ? <section key={block.section} aria-label={block.section} className="space-y-1">
                        <h4 className="font-medium">{block.section}</h4>
                        <div className="grid grid-cols-[max-content_max-content_max-content] gap-x-3 gap-y-1 items-center">
                            {block.groups.map(group => <div key={group.key} className="contents" role="group" aria-label={group.label}>
                                <span className="text-xs text-gray-700">{group.label}</span>
                                <span className="flex flex-wrap gap-1">{group.options.map(option => chip(group, option.value, option.label))}</span>
                                {groupControls(group, false)}
                            </div>)}
                        </div>
                    </section>
                    : block.groups.map(group => <section key={group.key} aria-label={group.label} className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h4 className="font-medium">{group.label}</h4>
                            {groupControls(group, group.layout !== 'row')}
                        </div>
                        <div role="group" aria-label={group.label} className={group.options.some(option => option.category) ? 'space-y-2' : 'flex flex-wrap gap-1'}>
                            {group.options.some(option => option.category)
                                ? categories(group).map(([category, options]) => {
                                    const values = options.map(option => option.value);
                                    return <div key={category} role="group" aria-label={category} className="grid grid-cols-[10rem_8rem_1fr] items-start gap-2">
                                        <span className="text-xs text-gray-600 pt-1">{category}</span>
                                        <span className="flex gap-2 text-xs pt-1">
                                            <button type="button" className="underline text-gray-600" aria-label={`Select all of ${category}`} title={`Require any of the ${category} books`}
                                                onClick={() => onChange(setChips(current, group.key, values, 'include'))}>All</button>
                                            <button type="button" className="underline text-gray-600" aria-label={`Clear ${category}`} title={`Stop filtering on the ${category} books`}
                                                onClick={() => onChange(setChips(current, group.key, values, undefined))}>None</button>
                                            <button type="button" className="underline text-gray-600" aria-label={`Only ${category}`} title={`Only the ${category} books`}
                                                onClick={() => onChange(setChips(clearGroup(current, group.key), group.key, values, 'include'))}>Only</button>
                                        </span>
                                        <span className="flex flex-wrap gap-1">
                                            {options.map(option => chip(group, option.value, option.label))}
                                        </span>
                                    </div>;
                                })
                                : group.options.map(option => chip(group, option.value, option.label))}
                        </div>
                        {group.range && <RangeSlider group={group} state={current} onChange={onChange} />}
                    </section>))}
            </div>
            <div className="flex justify-end p-3 border-t">
                <button type="button" className="border rounded px-4 py-1 bg-blue-600 text-white" onClick={onClose}>Done</button>
            </div>
        </div>
    </div>;
}
