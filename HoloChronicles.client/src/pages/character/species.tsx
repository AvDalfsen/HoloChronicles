import { useEffect, useState } from 'react';
import { Species, StartingChars } from '@/types/species';
import type { Character } from '@/types/character';
import type { Skill } from '@/types/skill';
import type { Talent } from '@/types/talent';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import { useCharacterStore } from '@/stores/characterStore';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { PlusSquare } from 'lucide-react';
import { planSpeciesChange, type SpeciesChange, type SpeciesChangeResult, type SpeciesDefinitions } from '@/domain/character/speciesChoices';
import {
    completeSpecies, getSelectedOptions, getSpeciesChoices, getSpeciesSkillGrants, getSpeciesSkillTraining,
    getSpeciesTalents, getSubSpeciesKey, skillMatchesType,
} from '@/domain/character/species';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import {
    useCachedData,
    SPECIES_API_KEY, SPECIES_CACHE_KEY, SKILLS_API_KEY, SKILLS_CACHE_KEY, TALENTS_API_KEY, TALENTS_CACHE_KEY,
    CAREERS_API_KEY, CAREERS_CACHE_KEY, SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY,
} from '@/pages/utils/fetcher';

export const CHAR_ORDER: [keyof StartingChars, string][] = [
    ['brawn', 'Br'],
    ['agility', 'Ag'],
    ['intellect', 'Int'],
    ['cunning', 'Cun'],
    ['willpower', 'Wil'],
    ['presence', 'Pr'],
];

type SortKey = 'name' | 'experience' | keyof StartingChars;

interface PendingChange {
    change: SpeciesChange;
    before: Character;
    plan: Extract<SpeciesChangeResult, { ok: true }>;
}

export default function SpeciesPage() {
    const speciesData = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const skillsData = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const talentsData = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    const careersData = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const specializationsData = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);

    const [sortKey, setSortKey] = useState<SortKey>('name');
    const [sortAsc, setSortAsc] = useState(true);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [pending, setPending] = useState<PendingChange | null>(null);
    const [error, setError] = useState<string | null>(null);
    const character = useCharacterStore(state => state.character);
    const changeSpecies = useCharacterStore(state => state.changeSpecies);

    useEffect(() => setSelectedKey(character.species || null), [character.species]);

    const sources = [speciesData, skillsData, talentsData, careersData, specializationsData];
    if (sources.some(source => source.loading)) return <p>Loading…</p>;
    const loadError = sources.find(source => source.error)?.error;
    if (loadError) return <p role="alert" className="text-red-500">{loadError}</p>;
    const species = speciesData.data;
    if (!species || !skillsData.data || !careersData.data || !specializationsData.data) return <p role="alert" className="text-red-500">Data missing.</p>;

    const definitions: SpeciesDefinitions = {
        species, skills: skillsData.data, careers: careersData.data, specializations: specializationsData.data,
    };
    const selectedSpecies = species.find(item => item.key === selectedKey) ?? null;
    const isCurrent = selectedSpecies?.key === character.species;

    const request = (change: SpeciesChange) => {
        setError(null);
        const before = useCharacterStore.getState().character;
        const plan = planSpeciesChange(before, change, definitions);
        if (!plan.ok) setError(plan.message);
        else if (plan.requiresConfirmation) setPending({ change, before, plan });
        else commit(change, before);
    };
    const commit = (change: SpeciesChange, before: Character) => {
        const result = changeSpecies(change, definitions, before);
        setPending(null);
        setError(result.ok ? null : result.message);
    };

    const sortBy = (key: SortKey) => {
        if (sortKey === key) {
            setSortAsc(!sortAsc);
        } else {
            setSortKey(key);
            setSortAsc(true);
        }
    };

    const sortedSpecies = [...species].sort((a, b) => {
        let aVal: string | number | undefined;
        let bVal: string | number | undefined;

        if (sortKey === 'experience') {
            aVal = a.startingAttrs?.experience ?? 0;
            bVal = b.startingAttrs?.experience ?? 0;
        } else if (sortKey === 'name') {
            aVal = a.name ?? '';
            bVal = b.name ?? '';
        } else { // Sorting by a characteristic
            aVal = a.startingChars?.[sortKey] ?? 0;
            bVal = b.startingChars?.[sortKey] ?? 0;
        }

        if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortAsc ? aVal - bVal : bVal - aVal;
        }

        return sortAsc
            ? String(aVal).localeCompare(String(bVal))
            : String(bVal).localeCompare(String(aVal));
    });

    const skillName = (key: string) => definitions.skills.find(skill => skill.key === key)?.name ?? key;
    const talentName = (key: string) => talentsData.data?.find(talent => talent.key === key)?.name ?? key;

    //TODO: Add a picture, a way to filter, and weapon and die modifiers.
    //TODO: Sort out global text and padding sizes instead of setting pixels
    return (
        <div className="z-20 p-5 w-full flex space-x-6">
            {/* Species Table */}
            <div className="sticky top-0 left-0 bg-white border rounded-lg shadow-md h-[calc(100vh-130px)] overflow-auto max-w-2xl">
                <table className="w-full table-fixed text-sm text-left border-collapse" aria-label="Species">
                    <thead className="table-header">
                        <tr>
                            <th className="table-cell w-[20%] min-w-[150px]">
                                <button onClick={() => sortBy('name')}>Name {sortKey === 'name' && (sortAsc ? '▲' : '▼')}</button>
                            </th>
                            <th className="table-cell w-[20px]">
                                <button onClick={() => sortBy('experience')}>Starting XP {sortKey === 'experience' && (sortAsc ? '▲' : '▼')}</button>
                            </th>
                            {CHAR_ORDER.map(([key, label]) => (
                                <th key={key} className="table-cell-small w-[15px]">
                                    <button onClick={() => sortBy(key)}>{label} {sortKey === key && (sortAsc ? '▲' : '▼')}</button>
                                </th>
                            ))}
                            <th className="table-cell-small w-[30px]"><span className="sr-only">Select</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedSpecies.map((s) => (
                            <tr
                                key={s.key}
                                className={`hover:bg-gray-50 transition-colors cursor-pointer ${selectedSpecies?.key === s.key ? 'bg-blue-50' : ''}`}
                                onClick={() => setSelectedKey(s.key)}
                            >
                                <td className="border-t px-4 py-2 w-[20%] font-medium">{s.name ?? 'Unnamed'}{s.key === character.species && ' (current)'}</td>
                                <td className="border-t px-4 py-2 w-[20px]">{s.startingAttrs?.experience ?? '-'}</td>
                                {CHAR_ORDER.map(([key]) => (
                                    <td key={key} className="border-t px-2 py-2 w-[15px]">
                                        {s.startingChars?.[key] ?? '—'}
                                    </td>
                                ))}
                                <td className="border-t px-2 py-2 w-[30px]">
                                    {selectedSpecies?.key === s.key && s.key !== character.species && (
                                        <button title="Select this species" aria-label={'Select ' + s.name}
                                            onClick={event => { event.stopPropagation(); request({ type: 'species', key: s.key }); }}>
                                            <PlusSquare className="w-5 h-5 text-blue-600" />
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Selected Species Info Card */}
            {selectedSpecies && (
                <div className="card w-1/3 h-[calc(100vh-130px)] overflow-auto space-y-3">
                    <h2 className="text-lg font-semibold">{selectedSpecies.name}</h2>
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                    <SpeciesFeatures species={selectedSpecies} character={character} isCurrent={isCurrent}
                        definitions={definitions} skillName={skillName} talentName={talentName} request={request} />
                    <div>
                        <strong>Description:</strong>
                        <FormattedDescription description={selectedSpecies.description} />
                    </div>
                    <p><strong>Sources:</strong></p>
                    <ul>
                        {selectedSpecies.sources?.map((source, index) => (
                            <li key={index}>{source}</li>
                        )) ?? <li>—</li>}
                    </ul>
                </div>
            )}

            {pending && <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50" onClick={() => setPending(null)}>
                <div role="dialog" aria-modal="true" aria-label="Confirm species change" className="bg-background p-6 rounded shadow-md max-w-lg w-full space-y-4"
                    onClick={event => event.stopPropagation()}>
                    <h3 className="text-lg font-semibold">Change species?</h3>
                    <p>This change will:</p>
                    <ul className="list-disc pl-5 space-y-2">
                        {pending.plan.consequences.characteristicsRefunded.map(item => <li key={item.key}>
                            Undo {item.ranks} bought {item.key} {item.ranks === 1 ? 'rank' : 'ranks'} and refund {item.xp} XP, because the species value changes.
                        </li>)}
                        {pending.plan.consequences.skillsRefunded.map(item => <li key={item.skillKey}>
                            Undo {item.ranks} purchased {skillName(item.skillKey)} {item.ranks === 1 ? 'rank' : 'ranks'} and refund {item.xp} XP.
                        </li>)}
                        {pending.plan.consequences.freeRanksRemoved.map(item => <li key={item.source + item.skillKey}>
                            Remove the free {item.source === 'career' ? 'career' : 'starting-specialization'} rank in {skillName(item.skillKey)}, which would go above rank 2.
                        </li>)}
                        {pending.plan.consequences.speciesSkillsRemoved.map(key => <li key={'species' + key}>Remove the free species rank in {skillName(key)}.</li>)}
                    </ul>
                    <p>Total XP refund: {-pending.plan.xpChange}.</p>
                    <div className="flex justify-end gap-4">
                        <button className="btn btn-outline" onClick={() => setPending(null)}>Cancel</button>
                        <button className="btn" onClick={() => commit(pending.change, pending.before)}>Apply change</button>
                    </div>
                </div>
            </div>}
        </div>
    );
}

interface FeatureProps {
    species: Species;
    character: Character;
    isCurrent: boolean;
    definitions: SpeciesDefinitions;
    skillName: (key: string) => string;
    talentName: (key: string) => string;
    request: (change: SpeciesChange) => void;
}

/** What the species grants, and for the character's own species, the choices it offers. */
function SpeciesFeatures({ species, character, isCurrent, definitions, skillName, talentName, request }: FeatureProps) {
    const choices = isCurrent ? getSpeciesChoices(character) : { options: [], nonCareerSkills: [], optionSkills: [] };
    const complete = completeSpecies(species, choices.subSpeciesKey);
    const subKey = getSubSpeciesKey(species, choices);
    const fixed = getSpeciesSkillGrants(complete, { ...choices, nonCareerSkills: [], optionSkills: [] }, definitions.skills).ranks;
    const talents = getSpeciesTalents(complete, choices);
    const training = getSpeciesSkillTraining(complete, choices);
    const careerKeys = isCurrent ? resolveCareerSkillKeys(character, definitions) : null;

    const pickList = (pool: 'non-career' | 'skill-type', picked: string[], allowed: number, eligible: Skill[]) => <fieldset className="space-y-1">
        <legend className="font-medium">{pool === 'non-career' ? 'Free ranks in non-career skills' : 'Free skill ranks'}: {picked.length} of {allowed} chosen</legend>
        {eligible.map(skill => {
            const checked = picked.includes(skill.key);
            const plan = planSpeciesChange(character, { type: 'skill', pool, skillKey: skill.key, selected: !checked }, definitions);
            return <label key={skill.key} className="flex items-center gap-2" title={plan.ok ? undefined : plan.message}>
                <input type="checkbox" checked={checked} disabled={!plan.ok}
                    onChange={() => request({ type: 'skill', pool, skillKey: skill.key, selected: !checked })} />
                {skill.name}
            </label>;
        })}
    </fieldset>;

    return <section aria-label="Species features" className="space-y-3">
        <p><strong>Starting experience:</strong> {complete.startingAttrs?.experience ?? '-'}</p>
        <p><strong>Wound threshold:</strong> {complete.startingAttrs?.woundThreshold ?? '-'} + Brawn; <strong>strain threshold:</strong> {complete.startingAttrs?.strainThreshold ?? '-'} + Willpower</p>
        <p>{CHAR_ORDER.map(([key, label]) => `${label} ${complete.startingChars?.[key] ?? '—'}`).join(' · ')}</p>
        {(species.subSpeciesList?.length ?? 0) > 0 && (isCurrent
            ? <label className="flex flex-col">
                <span className="font-medium">Sub-species</span>
                <select value={subKey} onChange={event => request({ type: 'sub-species', key: event.target.value })}>
                    {species.subSpeciesList!.map(sub => <option key={sub.key} value={sub.key}>{sub.name}</option>)}
                </select>
            </label>
            : <p><strong>Sub-species:</strong> {species.subSpeciesList!.map(sub => sub.name).join(', ')}. Select the species to choose one.</p>)}
        {fixed.size > 0 && <div>
            <strong>Free skill ranks:</strong>
            <ul>{[...fixed].map(([key, ranks]) => <li key={key}>{skillName(key)} {ranks}</li>)}</ul>
        </div>}
        {talents.length > 0 && <div>
            <strong>Talents:</strong>
            <ul>{talents.map(talent => <li key={talent.key}>{talentName(talent.key)}{talent.ranks > 1 ? ` (${talent.ranks} ranks)` : ''}</li>)}</ul>
        </div>}
        {getSelectedOptions(complete, choices).map(({ choice, option }) => (choice.options?.length ?? 0) > 1
            ? <fieldset key={choice.key}>
                <legend className="font-medium">{choice.name}</legend>
                {choice.options!.map(item => <label key={item.key} className="flex items-center gap-2">
                    <input type="radio" name={choice.key} checked={item.key === option.key} disabled={!isCurrent}
                        onChange={() => request({ type: 'option', choiceKey: choice.key!, optionKey: item.key! })} />
                    {item.name}
                </label>)}
            </fieldset>
            : <div key={choice.key}><strong>{option.name}</strong>{option.description && <FormattedDescription description={option.description} />}</div>)}
        {isCurrent && training.career + training.specialization > 0 && <p>
            The species adds {training.career} free career skill {training.career === 1 ? 'pick' : 'picks'} and {training.specialization} free
            specialization skill {training.specialization === 1 ? 'pick' : 'picks'}. Choose them on the Careers and Specializations pages.
        </p>}
        {isCurrent && training.nonCareer > 0 && careerKeys?.ok && pickList('non-career', choices.nonCareerSkills, training.nonCareer,
            definitions.skills.filter(skill => !careerKeys.keys.has(skill.key) || choices.nonCareerSkills.includes(skill.key)))}
        {isCurrent && training.skillType.length > 0 && pickList('skill-type', choices.optionSkills,
            training.skillType.reduce((sum, pool) => sum + pool.count, 0),
            definitions.skills.filter(skill => training.skillType.some(pool => skillMatchesType(skill, pool.type))))}
    </section>;
}
