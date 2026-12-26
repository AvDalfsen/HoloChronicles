import { Fragment, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
    activeChipCount, clearGroup, fromSavedFilters, includeAll, groupState, nextChipState, pruneState, rangeBounds, rangeText, setChip, setCombine, setRange, toSavedFilters,
    type ChipState, type FilterGroup, type FilterState, type SavedFilterState,
} from '@/lib/filters';
import { Button } from '@/components/ui/button';

// Filters in the style of 5etools: a pop-out dialog with every group, and a row of the active chips under the list's
// search bar, where a click removes a chip without opening the dialog.

interface StoredFilters {
    /** What the player has set; absent until they change something, so the default applies. */
    current?: SavedFilterState;
    /** A default the player saved. */
    saved?: SavedFilterState;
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
 * (the species page selects every book). The page passes its filter groups and that default to forData once its data has loaded.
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
        forData: <T,>(groups: readonly FilterGroup<T>[], pageDefault: FilterState = {}) => {
            const chosen = stored.current ?? stored.saved;
            return {
                state: chosen ? fromSavedFilters(chosen, groups, pageDefault) : pageDefault,
                setState: (state: FilterState) => setStored(previous => ({ ...previous, current: toSavedFilters(state, groups, pageDefault) })),
                saveDefault: (state: FilterState) => {
                    const saved = toSavedFilters(state, groups, pageDefault);
                    setStored({ current: saved, saved });
                },
                forgetSavedDefault: () => setStored(previous => ({ current: previous.current })),
                resetToDefault: () => setStored(previous => ({ saved: previous.saved })),
                hasSavedDefault: stored.saved !== undefined,
            };
        },
    };
}

// The chip classes live in index.css, so their look can change in one place.
const CHIP_CLASSES: Record<ChipState | 'none', string> = {
    none: 'chip-off',
    include: 'chip-include',
    exclude: 'chip-exclude',
};
const SECONDARY_INCLUDE = 'chip-include-secondary';

function chipClasses<T>(group: FilterGroup<T>, chip: ChipState | undefined): string {
    return chip === 'include' && !group.primary ? SECONDARY_INCLUDE : CHIP_CLASSES[chip ?? 'none'];
}

const CHIP_HELP = 'Click to require, click again to rule out, a third time to ignore. Right-click rules out at once.';

function chipName<T>(group: FilterGroup<T>, label: string): string {
    return group.layout === 'row' ? `${group.label} ${label}` : label;
}

/** More required books than this are shown as one count. */
const MAX_BOOK_CHIPS = 6;

/** The active chips in one row. A click removes a chip. */
export function FilterSummary<T>({ groups, state, onChange }: { groups: readonly FilterGroup<T>[]; state: FilterState; onChange: (state: FilterState) => void }) {
    const current = pruneState(state, groups);
    const chips = groups.flatMap(group => group.options.flatMap(option => {
        const chip = groupState(current, group.key).chips[option.value];
        return chip ? [{ group, option, chip }] : [];
    }));
    const ranges = groups.flatMap(group => {
        const chosen = groupState(current, group.key);
        return group.range && rangeBounds(group, chosen).some(bound => bound !== null) ? [{ group, text: rangeText(group, chosen) }] : [];
    });
    // Many required books say more as a count than as a wall of chips; ruled-out ones always show.
    const includedCount = (group: FilterGroup<T>) => chips.filter(item => item.group === group && item.chip === 'include').length;
    const summarised = groups.filter(group => group.primary && includedCount(group) > MAX_BOOK_CHIPS);
    if (chips.length === 0 && ranges.length === 0) return null;
    return <div className="flex flex-wrap gap-1 p-2 border-b" role="list" aria-label="Active filters">
        {summarised.map(group => <span key={group.key} role="listitem" className="text-xs hint px-1 py-0.5">
            {includedCount(group)} of {group.options.length} books
        </span>)}
        {chips.filter(item => item.chip === 'exclude' || !summarised.includes(item.group)).map(({ group, option, chip }) => {
            const description = `${group.label}: ${option.label} (${chip === 'include' ? 'required' : 'ruled out'})`;
            return <span key={group.key + option.value} role="listitem">
                <button type="button" title={`${description}. Click to remove.`} aria-label={`Remove ${description}`}
                    className={`chip group relative px-1.5 ${chipClasses(group, chip)}`}
                    onClick={() => onChange(setChip(current, group.key, option.value, undefined))}>
                    {option.short ?? chipName(group, option.label)}
                    {/* On hover a cross covers the chip, so it is clear a click removes it; the chip keeps its size. */}
                    <span aria-hidden className="chip-remove-overlay opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <X className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                </button>
            </span>;
        })}
        {ranges.map(({ group, text }) => {
            const description = `${group.label} ${text}`;
            return <span key={group.key + '-range'} role="listitem">
                <button type="button" title={`${description}. Click to remove.`} aria-label={`Remove ${description}`}
                    className={`chip group relative px-1.5 ${SECONDARY_INCLUDE}`}
                    onClick={() => onChange(setRange(current, group, undefined))}>
                    {description}
                    <span aria-hidden className="chip-remove-overlay opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <X className="w-3.5 h-3.5" strokeWidth={3} />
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
    '[&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-info',
    '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3',
    '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-info',
].join(' ');

/** Two handles on one track: everything between them matches. They can pass each other, so neither gets stuck behind the other. */
function RangeSlider<T>({ group, state, onChange }: { group: FilterGroup<T>; state: FilterState; onChange: (state: FilterState) => void }) {
    const scale = group.range!;
    const bounds = rangeBounds(group, groupState(state, group.key));
    /** Where each handle is while the player uses them. One that passed the other keeps being the one they hold. */
    const [held, setHeld] = useState<number[] | null>(null);
    const handles = held ?? [bounds[0] ?? scale.min, bounds[1] ?? scale.max];
    const low = Math.min(...handles), high = Math.max(...handles);
    const percent = (value: number) => ((value - scale.min) / Math.max(scale.max - scale.min, 1)) * 100;
    const move = (index: number, value: number) => {
        const next = handles.map((handle, place) => place === index ? value : handle);
        setHeld(next);
        onChange(setRange(state, group, [Math.min(...next), Math.max(...next)]));
    };
    return <div className="flex items-center gap-3 pt-1">
        <span className="text-xs tabular-nums w-8 text-right">{low}</span>
        <div className="relative h-5 w-72">
            <div className="range-track" />
            <div className="range-fill" style={{ left: `${percent(low)}%`, right: `${100 - percent(high)}%` }} />
            {['Lowest', 'Highest'].map((name, index) => <input key={name} type="range" aria-label={`${name} ${group.label}`} className={THUMB}
                min={scale.min} max={scale.max} step={scale.step} value={handles[index]}
                onChange={event => move(index, Number(event.target.value))} onBlur={() => setHeld(null)} />)}
        </div>
        <span className="text-xs tabular-nums w-8">{high}</span>
    </div>;
}

/** A lowest and a highest number to type in. An empty field sets no limit. */
function RangeFields<T>({ group, state, onChange }: { group: FilterGroup<T>; state: FilterState; onChange: (state: FilterState) => void }) {
    const scale = group.range!;
    const saved = rangeBounds(group, groupState(state, group.key)).map(bound => bound === null ? '' : String(bound));
    /** What's being typed, until the player leaves the field. */
    const [typed, setTyped] = useState<string[] | null>(null);
    const texts = typed ?? saved;
    const read = (values: string[]): [number, number] => [values[0] === '' ? scale.min : Number(values[0]), values[1] === '' ? scale.max : Number(values[1])];
    const type = (index: number, text: string) => {
        const next = texts.map((value, place) => place === index ? text : value);
        setTyped(next);
        const range = read(next);
        // Halfway through typing 1000, the highest can still be below the lowest.
        if (range[0] <= range[1]) onChange(setRange(state, group, range));
    };
    const finish = () => {
        if (typed) onChange(setRange(state, group, read(typed)));
        setTyped(null);
    };
    return <span className="flex items-center gap-2">
        {(['Lowest', 'Highest'] as const).map((name, index) => <Fragment key={name}>
            {index === 1 && <span className="text-xs hint">to</span>}
            <input type="number" min={0} aria-label={`${name} ${group.label}`} placeholder="any" className="input w-28 py-1 text-sm" value={texts[index]}
                onChange={event => type(index, event.target.value)} onBlur={finish} />
        </Fragment>)}
    </span>;
}

function RangeControl<T>(props: { group: FilterGroup<T>; state: FilterState; onChange: (state: FilterState) => void }) {
    return props.group.range!.fields ? <RangeFields {...props} /> : <RangeSlider {...props} />;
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
    // Finds chips by any part of their name, so "run" shows Free Running and Free Running (Improved).
    const [find, setFind] = useState('');
    const needle = find.trim().toLowerCase();
    const visible = (option: { label: string }) => !needle || option.label.toLowerCase().includes(needle);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const chip = (group: FilterGroup<T>, value: string, label: string, tag?: string) => {
        const chipState = groupState(current, group.key).chips[value];
        return <button key={value} type="button" title={tag ? `${tag}. ${CHIP_HELP}` : CHIP_HELP}
            aria-label={`${group.label}: ${label}${tag ? `, ${tag}` : ''}${chipState ? ` (${chipState === 'include' ? 'required' : 'ruled out'})` : ''}`}
            className={`chip ${chipClasses(group, chipState)}`}
            onClick={() => onChange(setChip(current, group.key, value, nextChipState(chipState)))}
            onContextMenu={event => {
                event.preventDefault();
                onChange(setChip(current, group.key, value, chipState === 'exclude' ? undefined : 'exclude'));
            }}>
            {label}
            {tag && <span className="chip-tag" aria-hidden="true">✦</span>}
        </button>;
    };

    const groupControls = (group: FilterGroup<T>, withCombine: boolean) => {
        const state = groupState(current, group.key);
        const allIncluded = group.options.every(option => state.chips[option.value] === 'include');
        return <div className="flex items-center gap-2 text-xs">
            {withCombine && <button type="button" className="chip chip-off"
                title="Whether an item needs any of the required chips or all of them"
                aria-label={`${group.label}: needs ${state.combine === 'or' ? 'any' : 'all'} of the required chips`}
                onClick={() => onChange(setCombine(current, group.key, state.combine === 'or' ? 'and' : 'or'))}>
                {state.combine === 'or' ? 'Any of' : 'All of'}
            </button>}
            {!allIncluded && group.selectAll && <Button variant="link" size="inline" aria-label={`Select all ${group.label}`}
                onClick={() => onChange({ ...current, [group.key]: { ...state, chips: Object.fromEntries(group.options.map(option => [option.value, 'include' as const])) } })}>
                All</Button>}
            {(Object.keys(state.chips).length > 0 || state.range) && <Button variant="link" size="inline" aria-label={`Clear ${group.label}`}
                onClick={() => onChange(clearGroup(current, group.key))}>Clear</Button>}
        </div>;
    };

    // Groups keep their order; consecutive groups of a section are drawn under one heading.
    const blocks: { section?: string; groups: FilterGroup<T>[] }[] = [];
    const shownGroups = groups
        .map(group => ({ ...group, options: group.options.filter(visible) }))
        .filter(group => group.options.length > 0 || (group.range && (!needle || group.label.toLowerCase().includes(needle))));
    for (const group of shownGroups) {
        const last = blocks[blocks.length - 1];
        if (group.section && last?.section === group.section) last.groups.push(group);
        else blocks.push({ section: group.section, groups: [group] });
    }

    return <div className="modal-backdrop items-start p-6" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label="Filters" onClick={event => event.stopPropagation()}
            className="modal w-full max-w-[1400px] max-h-full flex flex-col text-sm">
            <div className="flex items-center gap-3 p-3 border-b">
                <h3 className="dialog-title">Filters</h3>
                <span className="text-xs hint" aria-live="polite">{shown} of {total} shown · {activeChipCount(current)} active</span>
                <label className="flex-1 max-w-sm">
                    <span className="sr-only">Find a filter</span>
                    <input type="search" autoFocus value={find} onChange={event => setFind(event.target.value)}
                        placeholder="Find a filter, such as a skill or talent" className="input w-full py-1 text-sm" />
                </label>
                <span className="flex-1" />
                <Button variant="link" size="inline" title="Remove every filter; all books stay selected"
                    onClick={() => onChange(Object.fromEntries(groups.filter(group => group.selectAll).map(group => [group.key, includeAll(group)])))}>Clear all</Button>
                <Button variant="link" size="inline" onClick={onResetToDefault}>Reset to default</Button>
                <Button variant="link" size="inline" title="Use these filters as the default for this page" onClick={onSaveDefault}>Save as default</Button>
                {hasSavedDefault && <Button variant="link" size="inline" title="Go back to the page's own default" onClick={onForgetSavedDefault}>Forget saved default</Button>}
                <Button variant="ghost" size="icon" aria-label="Close filters" onClick={onClose}><X className="w-5 h-5" /></Button>
            </div>
            <div className="p-3 space-y-4 overflow-auto">
                <p className="text-xs hint">{CHIP_HELP}</p>
                {needle && shownGroups.length === 0 && <p className="hint">No filters match "{find.trim()}".</p>}
                {blocks.map(block => block.section
                    ? <section key={block.section} aria-label={block.section} className="space-y-1">
                        <h4 className="font-medium">{block.section}</h4>
                        <div className="grid grid-cols-[max-content_max-content_max-content] gap-x-3 gap-y-1 items-center">
                            {block.groups.map(group => <div key={group.key} className="contents" role="group" aria-label={group.label}>
                                <span className="text-xs hint">{group.label}</span>
                                {group.options.length > 0
                                    ? <span className="flex flex-wrap gap-1">{group.options.map(option => chip(group, option.value, option.label))}</span>
                                    : <span className="flex flex-wrap items-center gap-3">
                                        <RangeControl group={group} state={current} onChange={onChange} />
                                        {group.range?.hint && <span className="text-xs hint">{group.range.hint}</span>}
                                    </span>}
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
                                    return <div key={category} role="group" aria-label={category} className="space-y-1">
                                        <div className="flex items-baseline gap-3">
                                            <span className="text-xs font-semibold hint">{category}</span>
                                            <span className="flex gap-2 text-xs">
                                                {group.selectAll && <>
                                                    <Button variant="link" size="inline" aria-label={`Select all of ${category}`} title={`Require any of the ${category} chips`}
                                                        onClick={() => onChange(setChips(current, group.key, values, 'include'))}>All</Button>
                                                    <Button variant="link" size="inline" aria-label={`Clear ${category}`} title={`Stop filtering on the ${category} chips`}
                                                        onClick={() => onChange(setChips(current, group.key, values, undefined))}>None</Button>
                                                </>}
                                                <Button variant="link" size="inline" aria-label={`Only ${category}`} title={`Only the ${category} chips`}
                                                    onClick={() => onChange(setChips(clearGroup(current, group.key), group.key, values, 'include'))}>Only</Button>
                                            </span>
                                        </div>
                                        <span className="flex flex-wrap gap-1">
                                            {options.map(option => chip(group, option.value, option.label, option.tag))}
                                        </span>
                                    </div>;
                                })
                                : group.options.map(option => chip(group, option.value, option.label, option.tag))}
                        </div>
                        {group.range && <RangeControl group={group} state={current} onChange={onChange} />}
                    </section>))}
            </div>
            <div className="flex justify-end p-3 border-t">
                <Button onClick={onClose}>Done</Button>
            </div>
        </div>
    </div>;
}
