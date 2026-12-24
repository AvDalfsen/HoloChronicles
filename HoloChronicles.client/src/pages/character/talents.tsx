import React, { useRef, useState } from 'react';
import { useCharacterStore } from '@/stores/characterStore';
import type { Talent } from '@/types/talent';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import TalentSheet from '@/pages/utils/talentSheet';
import { LoadError } from '@/components/ui/loadError';
import { Button } from '@/components/ui/button';
import { FilterDialog, FilterSummary, usePersistentFilters } from '@/components/ui/filterPanel';
import { matchesFilters } from '@/lib/filters';
import { specializationFilterDefault, talentKeys, talentTreeFilterGroups } from './specializationFilters';
import { getSpecializationGroups, getStartingSpecializationKey } from '@/domain/character/specializationSelections';
import { getCharacterSpecies, getSpeciesChoices, getSpeciesTalents } from '@/domain/character/species';
import type { Species } from '@/types/species';
import {
    useCachedData, CAREERS_API_KEY, CAREERS_CACHE_KEY, TALENTS_API_KEY, TALENTS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY, SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';
import { useArrowKeys } from '@/lib/useArrowKeys';

/** The character's own trees: always listed, even when empty, and never hidden by search or filters. */
const OWNED_GROUPS = ['Starting Specialization', 'Purchased Specializations'];

export default function Talents() {
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    // On a narrow window the list folds away behind a button, so the tree keeps its room.
    const [listOpen, setListOpen] = useState(false);
    const [search, setSearch] = useState('');
    const savedFilters = usePersistentFilters('talents');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const character = useCharacterStore(state => state.character);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const talents = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    const specs = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const shownKey = selectedKey ?? getStartingSpecializationKey(character);
    const tableRef = useRef<HTMLTableElement>(null);
    useArrowKeys(tableRef, shownKey, setSelectedKey);

    if (specs.loading || talents.loading || careers.loading || species.loading) return <p>Loading…</p>;
    if (specs.error || talents.error || careers.error) return <LoadError sources={[specs, talents, careers]} />;
    if (!specs.data || !talents.data || !careers.data) return <p role="alert">Data missing.</p>;

    const career = careers.data.find(item => item.key === character.career);
    const selected = specs.data.find(spec => spec.key === shownKey);
    const speciesTalents = getSpeciesTalents(species.data ? getCharacterSpecies(character, species.data) : undefined, getSpeciesChoices(character));
    const speciesRanks = new Map(speciesTalents.map(talent => [talent.key, talent.ranks]));

    const filterGroups = talentTreeFilterGroups(specs.data, talents.data);
    const filters = savedFilters.forData(filterGroups, specializationFilterDefault(filterGroups));
    const filterState = filters.state;
    const needle = search.trim().toLowerCase();
    const talentName = (key: string) => talents.data!.find(talent => talent.key === key)?.name ?? key;
    // The search finds a specialization by its name or by any talent in its tree.
    const matches = (spec: Specialization) => (!needle || spec.name.toLowerCase().includes(needle)
        || talentKeys(spec).some(key => talentName(key).toLowerCase().includes(needle))) && matchesFilters(spec, filterGroups, filterState);
    const byName = (a: Specialization, b: Specialization) => a.name.localeCompare(b.name);
    const groups = getSpecializationGroups(character, specs.data, career);
    const owned = groups.filter(group => OWNED_GROUPS.includes(group.label));
    const browse = groups.filter(group => !OWNED_GROUPS.includes(group.label))
        .map(group => ({ ...group, specs: group.specs.filter(matches).sort(byName) }));
    const browseTotal = groups.filter(group => !OWNED_GROUPS.includes(group.label)).reduce((sum, group) => sum + group.specs.length, 0);
    const browseShown = browse.reduce((sum, group) => sum + group.specs.length, 0);

    const row = (spec: Specialization) => <tr key={spec.key} data-key={spec.key} onClick={() => { setSelectedKey(spec.key); setListOpen(false); }}
        className={`table-row ${selected?.key === spec.key ? 'table-row-selected' : ''}`}>
        <td className="table-cell font-medium">{spec.name}</td>
    </tr>;

    return <div className="page-split tree-page">
        <Button variant="outline" size="sm" className="tree-switch" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            {listOpen ? 'Hide list' : `${selected?.name ?? 'No tree chosen'} · Change specialization`}
        </Button>
        <div className={`panel tree-list ${listOpen ? 'tree-list-open' : ''}`}>
            <div className="panel-bar flex-wrap">
                <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>Filter</Button>
                <label className="flex-1 min-w-0">
                    <span className="sr-only">Find a specialization</span>
                    <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                        placeholder="Find a specialization" className="w-full border rounded px-2 py-1 text-sm" />
                </label>
                <span className="text-xs hint tabular-nums" aria-label={`${browseShown} of ${browseTotal} other specializations shown`}>
                    {browseShown}/{browseTotal}
                </span>
            </div>
            <FilterSummary groups={filterGroups} state={filterState} onChange={filters.setState} />
            <div className="overflow-auto flex-1 min-h-0 pb-10">
                <table ref={tableRef} className="data-table" aria-label="Specializations">
                    {owned.map(({ label, specs: entries }) => <tbody key={label}>
                        <tr className="table-group-row"><td className="px-4 py-1 text-xs font-semibold hint">{label}</td></tr>
                        {entries.length > 0 ? [...entries].sort(byName).map(row)
                            : <tr><td className="table-cell hint" aria-label="None">—</td></tr>}
                    </tbody>)}
                    <tbody><tr className="table-spacer" aria-hidden="true"><td /></tr></tbody>
                    {browse.filter(group => group.specs.length > 0).map(({ label, specs: entries }) => <tbody key={label}>
                        <tr className="table-group-row"><td className="px-4 py-1 text-xs font-semibold hint">{label}</td></tr>
                        {entries.map(row)}
                    </tbody>)}
                </table>
                {browseShown === 0 && <p className="hint p-4">No other specializations match your search and filters.</p>}
            </div>
        </div>
        <div className="tree-area">
            {speciesTalents.length > 0 && <section aria-label="Species talents">
                <h2 className="card-title">Species talents</h2>
                <ul>{speciesTalents.map(talent => <li key={talent.key}>
                    {talents.data?.find(item => item.key === talent.key)?.name ?? talent.key}{talent.ranks > 1 ? ` (${talent.ranks} ranks)` : ''}
                </li>)}</ul>
            </section>}
            {selected ? <TalentSheet specialization={selected} talents={talents.data} speciesRanks={speciesRanks} /> : <p>Specialization or talents not found.</p>}
        </div>
        {filtersOpen && <FilterDialog groups={filterGroups} state={filterState} onChange={filters.setState} onClose={() => setFiltersOpen(false)}
            shown={browseShown} total={browseTotal} hasSavedDefault={filters.hasSavedDefault}
            onSaveDefault={() => filters.saveDefault(filterState)} onForgetSavedDefault={filters.forgetSavedDefault}
            onResetToDefault={filters.resetToDefault} />}
    </div>;
}
