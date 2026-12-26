import type { FilterGroup, FilterState } from '@/lib/filters';
import { groupState } from '@/lib/filters';

/** The one filter that most players start with, always in view. It's the same filter as in the dialog. */
export function QuickFilter<T>({ group, state, onChange }: { group: FilterGroup<T>; state: FilterState; onChange: (state: FilterState) => void }) {
    const { chips } = groupState(state, group.key);
    const marked = group.options.filter(({ value }) => chips[value]);
    const only = marked.length === 1 && chips[marked[0].value] === 'include' ? marked[0].value : null;
    const pick = (value: string | null) => onChange({ ...state, [group.key]: { combine: 'or', chips: value ? { [value]: 'include' } : {} } });
    if (group.options.length > MAX_BUTTONS) return <label className="flex items-center gap-2 p-2 border-b text-sm">
        <span className="hint">{group.label}</span>
        <select className="input flex-1 py-1" value={only ?? (marked.length ? SEVERAL : '')} onChange={event => { if (event.target.value !== SEVERAL) pick(event.target.value || null); }}>
            <option value="">All</option>
            {marked.length > 0 && !only && <option value={SEVERAL}>As set in Filter</option>}
            {group.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
    </label>;
    return <div role="group" aria-label={group.label} className="flex flex-wrap gap-1 p-2 border-b">
        <button type="button" aria-pressed={marked.length === 0} className={`chip ${marked.length === 0 ? 'chip-include' : 'chip-off'}`} onClick={() => pick(null)}>All</button>
        {group.options.map(({ value, label }) => <button key={value} type="button" aria-pressed={chips[value] === 'include'}
            className={`chip ${chips[value] === 'include' ? 'chip-include' : chips[value] === 'exclude' ? 'chip-exclude' : 'chip-off'}`}
            onClick={() => pick(only === value ? null : value)}>{label}</button>)}
    </div>;
}

/** With more options than this, a list to choose from takes less room. */
const MAX_BUTTONS = 12;
const SEVERAL = '*';
