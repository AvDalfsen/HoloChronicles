import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { OptionChoice, Species, StartingChars, SubSpecies, WeaponModifier } from '@/types/species';
import type { Character, SpeciesChoices } from '@/types/character';
import type { Skill } from '@/types/skill';
import type { Talent } from '@/types/talent';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import { useCharacterStore } from '@/stores/characterStore';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { PlusSquare } from 'lucide-react';
import { planSpeciesChange, type SpeciesChange, type SpeciesChangeResult, type SpeciesDefinitions } from '@/domain/character/speciesChoices';
import {
    completeSpecies, getSelectedOptions, getSpeciesChoices, getSpeciesExperience, getSpeciesSkillGrants, getSpeciesSkillTraining,
    getSpeciesTalents, getSubSpeciesKey, NO_SPECIES_CHOICES, skillMatchesType,
} from '@/domain/character/species';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import { FilterDialog, FilterSummary, usePersistentFilters } from '@/components/ui/filterPanel';
import { matchesFilters } from '@/lib/filters';
import { bookAbbreviation, sourceBook, speciesFilterDefault, speciesFilterGroups } from './speciesFilters';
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

const CHAR_NAMES: Record<keyof StartingChars, string> = {
    brawn: 'Brawn', agility: 'Agility', intellect: 'Intellect', cunning: 'Cunning', willpower: 'Willpower', presence: 'Presence',
};

type SortKey = 'name' | 'experience' | keyof StartingChars;

interface PendingChange {
    change: SpeciesChange;
    before: Character;
    plan: Extract<SpeciesChangeResult, { ok: true }>;
}

interface Names {
    skill: (key: string) => string;
    talent: (key: string) => Talent | undefined;
}

export default function SpeciesPage() {
    const speciesData = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const skillsData = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const talentsData = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    const careersData = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const specializationsData = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);

    const [sortKey, setSortKey] = useState<SortKey>('name');
    const [sortAsc, setSortAsc] = useState(true);
    const [filter, setFilter] = useState('');
    const filters = usePersistentFilters('species');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    /** The sub-species a player is looking at for a species they haven't chosen; selecting the species takes it. */
    const [previewSub, setPreviewSub] = useState<Record<string, string>>({});
    const [pending, setPending] = useState<PendingChange | null>(null);
    const [error, setError] = useState<string | null>(null);
    const character = useCharacterStore(state => state.character);
    const changeSpecies = useCharacterStore(state => state.changeSpecies);

    useEffect(() => setSelectedKey(character.species || null), [character.species]);
    // Each species card is read from the top; the sections differ per species, so keeping the scroll position helps no one.
    const cardRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (cardRef.current) cardRef.current.scrollTop = 0;
    }, [selectedKey]);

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
    const isCurrent = !!selectedSpecies && selectedSpecies.key === character.species;
    const currentSpecies = species.find(item => item.key === character.species);
    const shownSubKey = (item: Species) => item.key === character.species
        ? getSubSpeciesKey(item, getSpeciesChoices(character))
        : getSubSpeciesKey(item, { ...NO_SPECIES_CHOICES, subSpeciesKey: previewSub[item.key] });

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
    const chooseSubSpecies = (key: string) => {
        if (!selectedSpecies) return;
        if (isCurrent) request({ type: 'sub-species', key });
        else setPreviewSub(previous => ({ ...previous, [selectedSpecies.key]: key }));
    };

    const sortBy = (key: SortKey) => {
        if (sortKey === key) {
            setSortAsc(!sortAsc);
        } else {
            setSortKey(key);
            setSortAsc(true);
        }
    };

    const needle = filter.trim().toLowerCase();
    const filterGroups = speciesFilterGroups(species, definitions.skills);
    const filterState = filters.resolve(speciesFilterDefault(filterGroups));
    const sortedSpecies = species.filter(item => (!needle || item.name?.toLowerCase().includes(needle)
        || item.subSpeciesList?.some(sub => sub.name?.toLowerCase().includes(needle))) && matchesFilters(item, filterGroups, filterState)).sort((a, b) => {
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

    const names: Names = {
        skill: key => definitions.skills.find(skill => skill.key === key)?.name ?? key,
        talent: key => talentsData.data?.find(talent => talent.key === key),
    };
    const selectLabel = (item: Species) => {
        const sub = item.subSpeciesList?.find(entry => entry.key === shownSubKey(item));
        return 'Select ' + item.name + (sub ? ` (${sub.name})` : '');
    };

    //TODO: Sort out global text and padding sizes instead of setting pixels
    return (
        <div className="z-20 p-5 w-full flex justify-center space-x-6">
            {/* Species Table */}
            <div className="bg-white border rounded-lg shadow-md h-[calc(100vh-130px)] max-w-2xl flex flex-col">
                <div className="flex items-center gap-2 p-2 border-b">
                    <button type="button" className="border rounded px-3 py-1 text-sm font-medium hover:bg-gray-100" onClick={() => setFiltersOpen(true)}>Filter</button>
                    <label className="flex-1">
                        <span className="sr-only">Find a species</span>
                        <input type="search" value={filter} onChange={event => setFilter(event.target.value)}
                            placeholder="Find a species or sub-species" className="w-full border rounded px-2 py-1 text-sm" />
                    </label>
                    <span className="text-xs text-gray-500 tabular-nums" aria-label={`${sortedSpecies.length} of ${species.length} species shown`}>
                        {sortedSpecies.length}/{species.length}
                    </span>
                    <button type="button" className="border rounded px-3 py-1 text-sm hover:bg-gray-100" title="Back to your default filters"
                        onClick={filters.resetToDefault}>Reset to default</button>
                </div>
                <FilterSummary groups={filterGroups} state={filterState} onChange={filters.setState} />
                <div className="overflow-auto flex-1 min-h-0">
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
                                    <button title={CHAR_NAMES[key]} onClick={() => sortBy(key)}>{label} {sortKey === key && (sortAsc ? '▲' : '▼')}</button>
                                </th>
                            ))}
                            <th className="table-cell-small w-[52px]">Source</th>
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
                                <td className="border-t px-4 py-2 w-[20%] font-medium">
                                    {s.name ?? 'Unnamed'}
                                    {s.key === character.species && <span className="ml-2 text-xs font-normal text-blue-700">(yours)</span>}
                                    {(s.subSpeciesList?.length ?? 0) > 0 && <span className="block text-xs font-normal text-gray-500">{s.subSpeciesList!.length} sub-species</span>}
                                </td>
                                <td className="border-t px-4 py-2 w-[20px]">{s.startingAttrs?.experience ?? '-'}</td>
                                {CHAR_ORDER.map(([key]) => (
                                    <td key={key} className="border-t px-2 py-2 w-[15px]">
                                        {s.startingChars?.[key] ?? '—'}
                                    </td>
                                ))}
                                <td className="border-t px-2 py-2 text-xs text-gray-600" title={s.sources?.join('; ')}>
                                    {[...new Set((s.sources ?? []).map(source => bookAbbreviation(sourceBook(source))))].join(', ')}
                                </td>
                                <td className="border-t px-2 py-2 w-[30px]">
                                    {selectedSpecies?.key === s.key && s.key !== character.species && (
                                        <button title={selectLabel(s)} aria-label={selectLabel(s)}
                                            onClick={event => { event.stopPropagation(); request({ type: 'species', key: s.key, subSpeciesKey: shownSubKey(s) }); }}>
                                            <PlusSquare className="w-5 h-5 text-blue-600" />
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {sortedSpecies.length === 0 && <tr><td colSpan={10} className="px-4 py-3 text-gray-500">No species match your search and filters.</td></tr>}
                    </tbody>
                </table>
                </div>
            </div>

            {/* Selected Species Info Card */}
            {selectedSpecies ? (
                <div ref={cardRef} aria-label="Species details" className="card flex-1 min-w-[22rem] max-w-3xl h-[calc(100vh-130px)] overflow-auto space-y-4">
                    <SpeciesHeader species={selectedSpecies} isCurrent={isCurrent} />
                    <StartingStrip species={completeSpecies(selectedSpecies, shownSubKey(selectedSpecies))}
                        choices={isCurrent ? getSpeciesChoices(character) : { ...NO_SPECIES_CHOICES, subSpeciesKey: shownSubKey(selectedSpecies) }} />
                    {!isCurrent && currentSpecies && <Comparison
                        looking={completeSpecies(selectedSpecies, shownSubKey(selectedSpecies))}
                        lookingChoices={{ ...NO_SPECIES_CHOICES, subSpeciesKey: shownSubKey(selectedSpecies) }}
                        current={completeSpecies(currentSpecies, shownSubKey(currentSpecies))}
                        currentChoices={getSpeciesChoices(character)}
                        currentName={speciesLabel(currentSpecies, shownSubKey(currentSpecies))}
                        skills={definitions.skills} names={names} />}
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                    <SpeciesFeatures species={selectedSpecies} subSpeciesKey={shownSubKey(selectedSpecies)} character={character} isCurrent={isCurrent}
                        definitions={definitions} names={names} request={request} chooseSubSpecies={chooseSubSpecies} />
                    <Section title="Background">
                        <FormattedDescription description={selectedSpecies.description} />
                    </Section>
                    {(selectedSpecies.sources?.length ?? 0) > 0 && <Section title="Sources">
                        <ul className="text-sm">{selectedSpecies.sources!.map((source, index) => <li key={index}>{source}</li>)}</ul>
                    </Section>}
                </div>
            ) : (
                <div className="card flex-1 max-w-3xl h-fit text-gray-600">
                    Pick a species in the table to see what it gets. Your species sets your starting characteristics, starting XP and
                    any free skill ranks and abilities.
                </div>
            )}

            {filtersOpen && <FilterDialog groups={filterGroups} state={filterState} onChange={filters.setState} onClose={() => setFiltersOpen(false)}
                shown={sortedSpecies.length} total={species.length} hasSavedDefault={filters.hasSavedDefault}
                onSaveDefault={() => filters.saveDefault(filterState)} onForgetSavedDefault={filters.forgetSavedDefault}
                onResetToDefault={filters.resetToDefault} />}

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
                            Undo {item.ranks} purchased {names.skill(item.skillKey)} {item.ranks === 1 ? 'rank' : 'ranks'} and refund {item.xp} XP.
                        </li>)}
                        {pending.plan.consequences.freeRanksRemoved.map(item => <li key={item.source + item.skillKey}>
                            Remove the free {item.source === 'career' ? 'career' : 'starting-specialization'} rank in {names.skill(item.skillKey)}, which would go above rank 2.
                        </li>)}
                        {pending.plan.consequences.speciesSkillsRemoved.map(key => <li key={'species' + key}>Remove the free species rank in {names.skill(key)}.</li>)}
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

function Section({ title, children }: { title: string; children: ReactNode }) {
    return <section aria-label={title} className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500 border-b pb-1">{title}</h3>
        {children}
    </section>;
}

/**
 * The colour of an image's top-left pixel, so the frame around a picture can match its background. Transparent
 * pictures, and browsers that won't read the pixels, get no colour and show the card's own background.
 */
function backgroundColour(image: HTMLImageElement): string | undefined {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d');
        if (!context) return undefined;
        context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
        const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
        return alpha < 128 ? undefined : `rgb(${red}, ${green}, ${blue})`;
    } catch {
        return undefined;
    }
}

/** Name, picture and whether this is the character's species, or how to choose it. */
function SpeciesHeader({ species, isCurrent }: { species: Species; isCurrent: boolean }) {
    const [failedKey, setFailedKey] = useState<string | null>(null);
    const [frame, setFrame] = useState<{ key: string; colour?: string } | null>(null);
    // OggDude's pictures are small (125 pixels tall), so they show at their own size, in a frame of their background colour.
    return <header className="flex gap-4 items-start">
        {failedKey !== species.key && <div className="rounded p-2 shrink-0"
            style={{ backgroundColor: frame?.key === species.key ? frame.colour : undefined }}>
            <img key={species.key} src={`${SPECIES_API_KEY}/${encodeURIComponent(species.key)}/image`} alt={species.name}
                className="block max-w-none" onError={() => setFailedKey(species.key)}
                onLoad={event => setFrame({ key: species.key, colour: backgroundColour(event.currentTarget) })} />
        </div>}
        <div className="space-y-1">
            <h2 className="text-lg font-semibold">{species.name}</h2>
            {isCurrent
                ? <p className="text-sm text-blue-700 font-medium">Your species. The choices below apply to your character.</p>
                : <p className="text-sm text-gray-600">
                    You are looking at this species. Choose it with the <PlusSquare aria-hidden className="inline w-4 h-4 text-blue-600" /> button
                    in its table row; you make its choices, if any, afterwards.
                </p>}
        </div>
    </header>;
}

function speciesLabel(species: Species, subSpeciesKey: string | undefined): string {
    const sub = species.subSpeciesList?.find(entry => entry.key === subSpeciesKey);
    return (species.name ?? species.key) + (sub ? ` (${sub.name})` : '');
}

/** The numbers a character starts with, across the top of the card, and anything else the species changes about them. */
function StartingStrip({ species, choices }: { species: Species; choices: SpeciesChoices }) {
    const attrs = species.startingAttrs;
    const brawn = species.startingChars?.brawn ?? 0;
    const willpower = species.startingChars?.willpower ?? 0;
    const extras = startingExtras(species);
    const tile = (label: string, value: ReactNode, note?: string) => <div key={label} className="border rounded py-1 px-1" title={note}>
        <dt className="text-xs text-gray-500">{label}</dt>
        <dd className="text-lg font-semibold leading-tight">{value}</dd>
        {note && <dd className="text-[10px] text-gray-500">{note}</dd>}
    </div>;
    return <div className="space-y-1">
        <dl className="grid grid-cols-9 gap-1.5 text-center items-start" aria-label="Starting values">
            {CHAR_ORDER.map(([key]) => tile(CHAR_NAMES[key], species.startingChars?.[key] ?? '—'))}
            {tile('Starting XP', getSpeciesExperience(species, choices))}
            {tile('Wounds', (attrs?.woundThreshold ?? 0) + brawn, `${attrs?.woundThreshold ?? 0} + Br`)}
            {tile('Strain', (attrs?.strainThreshold ?? 0) + willpower, `${attrs?.strainThreshold ?? 0} + Wil`)}
        </dl>
        {extras.length > 0 && <p className="text-sm text-gray-700">{extras.join(' · ')}</p>}
    </div>;
}

function signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
}

function startingExtras(species: Species): string[] {
    const attrs = species.startingAttrs;
    return [
        attrs?.soakValue ? `Soak ${signed(attrs.soakValue)}` : '',
        attrs?.defenseMelee ? `Melee defense ${attrs.defenseMelee}` : '',
        attrs?.defenseRanged ? `Ranged defense ${attrs.defenseRanged}` : '',
        attrs?.forceRating ? `Force rating ${attrs.forceRating}` : '',
        attrs?.encumbranceBonus ? `Encumbrance threshold ${signed(attrs.encumbranceBonus)}` : '',
        species.cyberneticsAdjust ? `Cybernetics cap ${signed(species.cyberneticsAdjust)}` : '',
        species.noForceAbilities ? 'Cannot become Force-sensitive' : '',
    ].filter(Boolean);
}

interface ComparisonProps {
    looking: Species;
    lookingChoices: SpeciesChoices;
    current: Species;
    currentChoices: SpeciesChoices;
    currentName: string;
    skills: readonly Skill[];
    names: Names;
}

/**
 * What a character would gain and lose by switching from their species to the one they are looking at. Only what the
 * species fixes counts; picks are made after switching, so they show under Skills and Choices instead.
 */
function Comparison({ looking, lookingChoices, current, currentChoices, currentName, skills, names }: ComparisonProps) {
    const changes: { text: string; gain: boolean }[] = [];
    const number = (label: string, after: number, before: number, moreIsBetter = true) => {
        if (after !== before) changes.push({ text: `${signed(after - before)} ${label}`, gain: (after > before) === moreIsBetter });
    };
    for (const [key] of CHAR_ORDER) number(CHAR_NAMES[key], looking.startingChars?.[key] ?? 0, current.startingChars?.[key] ?? 0);
    number('XP', getSpeciesExperience(looking, lookingChoices), getSpeciesExperience(current, currentChoices));
    const attr = (species: Species, key: 'woundThreshold' | 'strainThreshold' | 'soakValue' | 'defenseMelee' | 'defenseRanged' | 'forceRating' | 'encumbranceBonus') =>
        species.startingAttrs?.[key] ?? 0;
    number('wound threshold base', attr(looking, 'woundThreshold'), attr(current, 'woundThreshold'));
    number('strain threshold base', attr(looking, 'strainThreshold'), attr(current, 'strainThreshold'));
    number('soak', attr(looking, 'soakValue'), attr(current, 'soakValue'));
    number('melee defense', attr(looking, 'defenseMelee'), attr(current, 'defenseMelee'));
    number('ranged defense', attr(looking, 'defenseRanged'), attr(current, 'defenseRanged'));
    number('Force rating', attr(looking, 'forceRating'), attr(current, 'forceRating'));
    number('encumbrance threshold', attr(looking, 'encumbranceBonus'), attr(current, 'encumbranceBonus'));
    number('cybernetics cap', looking.cyberneticsAdjust ?? 0, current.cyberneticsAdjust ?? 0);
    if (!!looking.noForceAbilities !== !!current.noForceAbilities) changes.push(looking.noForceAbilities
        ? { text: 'cannot become Force-sensitive', gain: false } : { text: 'can become Force-sensitive', gain: true });

    const fixed = (species: Species, choices: SpeciesChoices) => getSpeciesSkillGrants(species,
        { ...NO_SPECIES_CHOICES, subSpeciesKey: choices.subSpeciesKey }, skills).ranks;
    const afterRanks = fixed(looking, lookingChoices);
    const beforeRanks = fixed(current, currentChoices);
    for (const key of new Set([...beforeRanks.keys(), ...afterRanks.keys()])) {
        const after = afterRanks.get(key) ?? 0;
        const before = beforeRanks.get(key) ?? 0;
        if (after > before) changes.push({ text: `gains ${names.skill(key)} ${after}`, gain: true });
        else if (after < before) changes.push({ text: `loses ${names.skill(key)}${after ? ` (${before} → ${after})` : ` ${before}`}`, gain: false });
    }
    const talentKeys = (species: Species) => new Set(getSpeciesTalents(species, { ...NO_SPECIES_CHOICES }).map(talent => talent.key));
    const afterTalents = talentKeys(looking);
    const beforeTalents = talentKeys(current);
    for (const key of afterTalents) if (!beforeTalents.has(key)) changes.push({ text: `gains ${names.talent(key)?.name ?? key}`, gain: true });
    for (const key of beforeTalents) if (!afterTalents.has(key)) changes.push({ text: `loses ${names.talent(key)?.name ?? key}`, gain: false });

    return <section aria-label="Compared with species" className="border rounded p-2 bg-gray-50 space-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Compared with {currentName}</h3>
        {changes.length === 0
            ? <p className="text-sm text-gray-600">Same starting values, skills and talents.</p>
            : <ul className="flex flex-wrap gap-1 text-xs">{changes.map(change => <li key={change.text}
                className={`rounded px-2 py-0.5 border ${change.gain ? 'bg-green-50 border-green-300 text-green-800' : 'bg-red-50 border-red-300 text-red-800'}`}>
                {change.text}</li>)}</ul>}
    </section>;
}

interface FeatureProps {
    species: Species;
    subSpeciesKey: string | undefined;
    character: Character;
    isCurrent: boolean;
    definitions: SpeciesDefinitions;
    names: Names;
    request: (change: SpeciesChange) => void;
    chooseSubSpecies: (key: string) => void;
}

/**
 * Everything the species gives, for any species a player looks at. Only the character's own species has working
 * choices; for another species the choices are described, so the player knows what they will get to pick.
 */
function SpeciesFeatures({ species, subSpeciesKey, character, isCurrent, definitions, names, request, chooseSubSpecies }: FeatureProps) {
    const choices: SpeciesChoices = isCurrent ? getSpeciesChoices(character) : { ...NO_SPECIES_CHOICES, subSpeciesKey };
    const complete = completeSpecies(species, subSpeciesKey);
    const fixedGrants = getSpeciesSkillGrants(complete, { ...choices, nonCareerSkills: [], optionSkills: [] }, definitions.skills);
    const talents = getSpeciesTalents(complete, choices);
    const training = getSpeciesSkillTraining(complete, choices);
    const multiChoices = (complete.optionChoices ?? []).filter(choice => (choice.options?.length ?? 0) > 1);
    const abilities = getSelectedOptions(complete, choices).filter(({ choice }) => (choice.options?.length ?? 0) <= 1);
    const hasSkillFeatures = fixedGrants.ranks.size > 0 || fixedGrants.careerKeys.size > 0
        || training.career + training.specialization + training.nonCareer > 0 || training.skillType.length > 0;

    return <div aria-label="Species features" role="region" className="space-y-4">
        {(species.subSpeciesList?.length ?? 0) > 0 && <Section title="Sub-species">
            <p className="text-sm text-gray-600">
                {isCurrent ? 'Your character is one of these. Changing it updates the values on this page.'
                    : 'A character of this species is one of these. Pick one to see what it gets; the select button takes the one you pick.'}
            </p>
            <fieldset className="space-y-2">
                <legend className="sr-only">Sub-species</legend>
                {species.subSpeciesList!.map(sub => <label key={sub.key}
                    className={`flex gap-3 border rounded p-3 cursor-pointer ${sub.key === subSpeciesKey ? 'border-blue-500 bg-blue-50' : ''}`}>
                    <input type="radio" name={'sub-' + species.key} className="mt-1" checked={sub.key === subSpeciesKey}
                        aria-label={sub.name} onChange={() => sub.key && chooseSubSpecies(sub.key)} />
                    <span className="space-y-1">
                        <span className="block font-medium">{sub.name}</span>
                        <SubSpeciesSummary sub={sub} names={names} />
                        {sub.description && <span className="block text-sm text-gray-700"><FormattedDescription description={sub.description} /></span>}
                    </span>
                </label>)}
            </fieldset>
        </Section>}

        <Section title="Skills">
            {!hasSkillFeatures && multiChoices.length === 0 && <p className="text-sm text-gray-600">No free skill ranks from the species.</p>}
            {fixedGrants.ranks.size > 0 && <p className="text-sm"><strong>Free ranks:</strong> {[...fixedGrants.ranks]
                .map(([key, ranks]) => `${names.skill(key)} ${ranks}`).join(', ')}</p>}
            {fixedGrants.careerKeys.size > 0 && <p className="text-sm"><strong>Career skills:</strong> {[...fixedGrants.careerKeys]
                .map(names.skill).join(', ')} {fixedGrants.careerKeys.size === 1 ? 'counts as a career skill' : 'count as career skills'} for you.</p>}
            <SkillPicks species={complete} choices={choices} character={character} isCurrent={isCurrent} definitions={definitions} request={request} />
            {hasSkillFeatures && <p className="text-xs text-gray-500">
                Free ranks from your species, career and specialization together can't take a skill above rank 2.
            </p>}
        </Section>

        {multiChoices.length > 0 && <Section title="Choices">
            {!isCurrent && <p className="text-sm text-gray-600">You choose one of each after selecting the species.</p>}
            {multiChoices.map(choice => <OptionChoiceView key={choice.key} choice={choice} choices={choices} isCurrent={isCurrent} request={request} />)}
        </Section>}

        {talents.length > 0 && <Section title="Talents">
            {talents.map(({ key, ranks }) => {
                const talent = names.talent(key);
                return <details key={key} className="text-sm">
                    <summary className="cursor-pointer font-medium">{talent?.name ?? key}{ranks > 1 ? ` (${ranks} ranks)` : ''}</summary>
                    {talent?.description && <div className="pl-4 pt-1"><FormattedDescription description={talent.description} /></div>}
                </details>;
            })}
        </Section>}

        {(complete.weaponModifiers?.length ?? 0) > 0 && <Section title="Natural weapons">
            <ul className="text-sm list-disc pl-5">{complete.weaponModifiers!.map((weapon, index) => <li key={index}>{describeWeapon(weapon, names)}</li>)}</ul>
        </Section>}

        {abilities.length > 0 && <Section title="Abilities">
            {abilities.map(({ choice, option }) => <div key={choice.key} className="text-sm">
                <strong>{option.name}</strong>
                {option.description && <FormattedDescription description={option.description} />}
            </div>)}
        </Section>}
    </div>;
}

/** What a sub-species changes, in one line. */
function SubSpeciesSummary({ sub, names }: { sub: SubSpecies; names: Names }) {
    const parts: string[] = [];
    for (const [key] of CHAR_ORDER) {
        const value = sub.startingChars?.[key];
        if (value !== undefined && value !== null) parts.push(`${CHAR_NAMES[key]} ${value}`);
    }
    if (sub.startingAttrs?.woundThreshold) parts.push(`wound threshold ${sub.startingAttrs.woundThreshold} + Brawn`);
    if (sub.startingAttrs?.strainThreshold) parts.push(`strain threshold ${sub.startingAttrs.strainThreshold} + Willpower`);
    if (sub.startingAttrs?.experience) parts.push(`${sub.startingAttrs.experience} starting XP`);
    for (const modifier of sub.skillModifiers ?? []) {
        if (!modifier.key) continue;
        const ranks = (modifier.rankStart ?? 0) + (modifier.rankAdd ?? 0);
        if (ranks > 0) parts.push(`${names.skill(modifier.key)} ${ranks}`);
        if (modifier.isCareer) parts.push(`${names.skill(modifier.key)} as a career skill`);
    }
    for (const modifier of sub.talentModifiers ?? []) if (modifier.key) parts.push(names.talent(modifier.key)?.name ?? modifier.key);
    for (const choice of sub.optionChoices ?? []) {
        const options = choice.options ?? [];
        parts.push(options.length > 1 ? `choice of ${options.map(option => option.name).join(' or ')}` : options[0]?.name ?? choice.name ?? '');
    }
    if ((sub.weaponModifiers?.length ?? 0) > 0) parts.push('natural weapon');
    const text = parts.filter(Boolean).join(' · ');
    return text ? <span className="block text-sm">{text}</span> : null;
}

function OptionChoiceView({ choice, choices, isCurrent, request }: {
    choice: OptionChoice; choices: SpeciesChoices; isCurrent: boolean; request: (change: SpeciesChange) => void;
}) {
    const options = choice.options ?? [];
    const selected = choices.options.find(item => item.choiceKey === choice.key)?.optionKey ?? options[0]?.key;
    return <fieldset className="space-y-2 text-sm">
        <legend className="font-medium">{choice.name}: {isCurrent ? 'choose one' : `one of ${options.length}`}</legend>
        {options.map(option => {
            const extra = option.experience ? ` (${option.experience > 0 ? '+' : ''}${option.experience} starting XP)` : '';
            const body = <span>
                <span className="font-medium">{option.name}{extra}</span>
                {option.description && <FormattedDescription description={option.description} />}
            </span>;
            return isCurrent
                ? <label key={option.key} className="flex gap-2 items-start cursor-pointer">
                    <input type="radio" name={choice.key} className="mt-1" checked={option.key === selected} aria-label={option.name}
                        onChange={() => request({ type: 'option', choiceKey: choice.key!, optionKey: option.key! })} />
                    {body}
                </label>
                : <div key={option.key} className="pl-4 border-l-2">{body}</div>;
        })}
    </fieldset>;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Free skill picks: described for any species, and chosen here for the character's own. */
function SkillPicks({ species, choices, character, isCurrent, definitions, request }: {
    species: Species; choices: SpeciesChoices; character: Character; isCurrent: boolean; definitions: SpeciesDefinitions;
    request: (change: SpeciesChange) => void;
}) {
    const training = getSpeciesSkillTraining(species, choices);
    const typeTotal = training.skillType.reduce((sum, pool) => sum + pool.count, 0);
    const typeNames = training.skillType.map(pool => pool.type === 'all' ? 'any skill' : `the ${pool.type} skills`).join(' or ');
    const careerKeys = isCurrent ? resolveCareerSkillKeys(character, definitions) : null;

    const pickList = (pool: 'non-career' | 'skill-type', picked: string[], allowed: number, eligible: Skill[]) => <fieldset className="space-y-1">
        <legend className="font-medium">{pool === 'non-career' ? 'Free ranks in non-career skills' : 'Free skill ranks'}: {picked.length} of {allowed} chosen</legend>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1">
            {eligible.map(skill => {
                const checked = picked.includes(skill.key);
                const plan = planSpeciesChange(character, { type: 'skill', pool, skillKey: skill.key, selected: !checked }, definitions);
                return <label key={skill.key} className="flex items-center gap-2" title={plan.ok ? undefined : plan.message}>
                    <input type="checkbox" checked={checked} disabled={!plan.ok}
                        onChange={() => request({ type: 'skill', pool, skillKey: skill.key, selected: !checked })} />
                    {skill.name}
                </label>;
            })}
        </div>
    </fieldset>;

    const extra = [
        training.career > 0 && `${plural(training.career, 'more free career skill rank')} (choose on the Careers page)`,
        training.specialization > 0 && `${plural(training.specialization, 'more free specialization skill rank')} (choose on the Specializations page)`,
    ].filter(Boolean);

    return <div className="space-y-3 text-sm">
        {extra.length > 0 && <p><strong>Extra picks:</strong> {extra.join(' and ')}.</p>}
        {training.nonCareer > 0 && (!isCurrent
            ? <p><strong>Free picks:</strong> one rank each in {plural(training.nonCareer, 'skill')} that {training.nonCareer === 1 ? "isn't a career skill" : "aren't career skills"} for
                your career and specializations. You choose after selecting the species.</p>
            : !character.career
                ? <p><strong>Free picks:</strong> one rank each in {plural(training.nonCareer, 'non-career skill')}. Choose a career first: which skills
                    are non-career depends on it.</p>
                : careerKeys?.ok && pickList('non-career', choices.nonCareerSkills, training.nonCareer,
                    definitions.skills.filter(skill => !careerKeys.keys.has(skill.key) || choices.nonCareerSkills.includes(skill.key))))}
        {typeTotal > 0 && (!isCurrent
            ? <p><strong>Free picks:</strong> one rank each in {plural(typeTotal, 'skill')} from {typeNames}. You choose after selecting the species.</p>
            : pickList('skill-type', choices.optionSkills, typeTotal,
                definitions.skills.filter(skill => training.skillType.some(pool => skillMatchesType(skill, pool.type)))))}
    </div>;
}

const QUALITY_NAMES: Record<string, string> = {
    STUNDAMAGE: 'Stun Damage', SLOWFIRING: 'Slow-Firing',
};

function describeWeapon(weapon: WeaponModifier, names: Names): string {
    const details: string[] = [];
    if (weapon.damage) details.push(`damage ${weapon.damage}`);
    if (weapon.damageAdd) details.push(`+${weapon.damageAdd} damage`);
    if (weapon.crit) details.push(`Critical ${weapon.crit}`);
    const range = (weapon.rangeValue ?? '').replace(/^wr/, '');
    if (range && range !== 'NoRange') details.push(`${range} range`);
    for (const quality of weapon.qualities ?? []) {
        if (!quality.key) continue;
        const name = QUALITY_NAMES[quality.key] ?? quality.key.charAt(0) + quality.key.slice(1).toLowerCase();
        details.push(quality.count ? `${name} ${quality.count}` : name);
    }
    const list = details.join(', ');
    if (weapon.unarmedName) return `${weapon.unarmedName} (${names.skill(weapon.skillKey || weapon.allSkillKey || '')}): ${list}`;
    return `${names.skill(weapon.allSkillKey || weapon.skillKey || '')} attacks: ${list}`;
}
