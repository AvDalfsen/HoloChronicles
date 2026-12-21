import React, { useState } from 'react';
import { useCharacterStore } from '@/stores/characterStore';
import type { Talent } from '@/types/talent';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import TalentSheet from '@/pages/utils/talentSheet';
import { getSpecializationGroups, getStartingSpecializationKey } from '@/domain/character/specializationSelections';
import { getCharacterSpecies, getSpeciesChoices, getSpeciesTalents } from '@/domain/character/species';
import type { Species } from '@/types/species';
import {
    useCachedData, CAREERS_API_KEY, CAREERS_CACHE_KEY, TALENTS_API_KEY, TALENTS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY, SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';

export default function Talents() {
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const character = useCharacterStore(state => state.character);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const talents = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    const specs = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);

    if (specs.loading || talents.loading || careers.loading || species.loading) return <p>Loading…</p>;
    if (specs.error || talents.error || careers.error) return <p role="alert">{specs.error || talents.error || careers.error}</p>;
    if (!specs.data || !talents.data || !careers.data) return <p role="alert">Data missing.</p>;

    const career = careers.data.find(item => item.key === character.career);
    const selected = specs.data.find(spec => spec.key === (selectedKey ?? getStartingSpecializationKey(character)));
    const speciesTalents = getSpeciesTalents(species.data ? getCharacterSpecies(character, species.data) : undefined, getSpeciesChoices(character));
    const speciesRanks = new Map(speciesTalents.map(talent => [talent.key, talent.ranks]));
    return <div className="z-20 p-5 w-full flex items-start space-x-6">
        <div className="h-[43vw] w-[15vw] min-w-[200px] overflow-y-auto pb-10 bg-white border rounded-lg shadow-md sticky top-0">
            <table className="w-full table-fixed text-sm text-left border-collapse">
                <thead className="table-header"><tr><th className="table-cell">Name</th></tr></thead>
                <tbody>{getSpecializationGroups(character, specs.data, career).map(({ label, specs: entries }) => entries.length > 0 && <React.Fragment key={label}>
                    <tr className="bg-gray-100"><td className="px-4 py-2 font-semibold text-gray-700">{label}</td></tr>
                    {entries.map(spec => <tr key={spec.key} onClick={() => setSelectedKey(spec.key)}
                        className={`hover:bg-gray-50 cursor-pointer ${selected?.key === spec.key ? 'bg-blue-50' : ''}`}>
                        <td className="border-t px-4 py-2 font-medium">{spec.name}</td>
                    </tr>)}
                </React.Fragment>)}</tbody>
            </table>
        </div>
        <div className="space-y-4">
            {speciesTalents.length > 0 && <section aria-label="Species talents">
                <h2 className="text-lg font-semibold">Species talents</h2>
                <ul>{speciesTalents.map(talent => <li key={talent.key}>
                    {talents.data?.find(item => item.key === talent.key)?.name ?? talent.key}{talent.ranks > 1 ? ` (${talent.ranks} ranks)` : ''}
                </li>)}</ul>
            </section>}
            {selected ? <TalentSheet specialization={selected} talents={talents.data} speciesRanks={speciesRanks} /> : <p>Specialization or talents not found.</p>}
        </div>
    </div>;
}
