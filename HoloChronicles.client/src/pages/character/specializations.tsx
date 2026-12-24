import { useEffect, useRef, useState } from 'react';
import { CHARACTERISTIC_SHORT } from './skillGroups';
import { useCharacterStore } from '@/stores/characterStore';
import type { Character } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import type { Career } from '@/types/career';
import type { Skill } from '@/types/skill';
import type { Species } from '@/types/species';
import type { Talent } from '@/types/talent';
import {
    useCachedData, CAREERS_API_KEY, CAREERS_CACHE_KEY, SKILLS_API_KEY, SKILLS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY, SPECIES_API_KEY, SPECIES_CACHE_KEY, TALENTS_API_KEY, TALENTS_CACHE_KEY,
} from '@/pages/utils/fetcher';
import { useArrowKeys } from '@/lib/useArrowKeys';
import { MinusSquare, PlusSquare } from 'lucide-react';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { sourceAbbreviations } from '@/lib/sourceBooks';
import { getFreeSkillAllowance, planCharacterChoice } from '@/domain/character/careerChoices';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import { planPaidSpecializationChange, type PaidSpecializationDefinitions, type PaidSpecializationResult } from '@/domain/character/paidSpecializations';
import {
    getOwnedSpecializationKeys, getStartingSpecializationKey, getSpecializationGroups, getSpecializationPurchaseCost, getSpecializationSurcharge,
} from '@/domain/character/specializationSelections';
import { useCharacterChoiceAction, type CharacterChoiceAction } from '@/features/character/useCharacterChoiceAction';
import { CharacterChoiceFeedback } from '@/components/character/choiceConfirmation';
import { FreeRanksLeft, InfoToggle, Section, StatStrip, type StatTile } from '@/components/character/detailCard';
import { ForceWarning } from '@/components/character/forceWarning';
import { TalentTreePreview } from '@/components/character/talentTreePreview';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/loadError';
import { FilterDialog, FilterSummary, usePersistentFilters } from '@/components/ui/filterPanel';
import { matchesFilters } from '@/lib/filters';
import { specializationFilterDefault, specializationFilterGroups, talentKeys } from './specializationFilters';

const forceRatingOf = (spec: Specialization) => spec.attributes?.forceRating ?? 0;
const isOwnedGroup = (group: { label: string }) => group.label === 'Starting Specialization' || group.label === 'Purchased Specializations';
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

interface Definitions {
    careers: Career[];
    skills: Skill[];
    specializations: Specialization[];
    species: Species[];
}

/** A purchase or sale of a paid specialization that waits for confirmation. */
interface PendingChange {
    type: 'purchase' | 'sell';
    spec: Specialization;
    before: Character;
    definitions: PaidSpecializationDefinitions;
    plan: Extract<PaidSpecializationResult, { ok: true }>;
}

/** How a specialization stands for this character, which decides what its detail card offers. */
type Standing = 'starting' | 'purchased' | 'available';

export default function Specializations() {
    const character = useCharacterStore(state => state.character);
    const changePaidSpecialization = useCharacterStore(state => state.changePaidSpecialization);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [pending, setPending] = useState<PendingChange | null>(null);
    const [search, setSearch] = useState('');
    const savedFilters = usePersistentFilters('specializations');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const specs = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const talents = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    const definitions: Definitions = { careers: careers.data ?? [], skills: skills.data ?? [], specializations: specs.data ?? [], species: species.data ?? [] };
    const action = useCharacterChoiceAction(definitions);

    // Each specialization is read from the top; keeping the previous one's scroll position helps no one.
    const cardRef = useRef<HTMLDivElement>(null);
    const startingKey = getStartingSpecializationKey(character);
    const shownKey = selectedKey ?? startingKey;
    useEffect(() => {
        if (cardRef.current) cardRef.current.scrollTop = 0;
    }, [shownKey]);
    const tableRef = useRef<HTMLTableElement>(null);
    useArrowKeys(tableRef, shownKey, setSelectedKey);

    if (specs.loading || careers.loading || skills.loading || species.loading || talents.loading) return <p>Loading…</p>;
    if (specs.error || careers.error || skills.error) return <LoadError sources={[specs, careers, skills]} />;
    if (!specs.data || !careers.data || !skills.data) return <p role="alert" className="error-text">Data missing.</p>;

    const career = careers.data.find(item => item.key === character.career);
    const shown = specs.data.find(item => item.key === shownKey);
    const owned = getOwnedSpecializationKeys(character);
    const standingOf = (spec: Specialization): Standing =>
        spec.key === startingKey ? 'starting' : owned.includes(spec.key) ? 'purchased' : 'available';
    const selection = shown && standingOf(shown) === 'available'
        ? (startingKey ? planPaidSpecializationChange(character, { type: 'purchase', key: shown.key }, definitions)
            : planCharacterChoice(character, { type: 'starting-specialization', key: shown.key }, definitions))
        : null;
    const filterGroups = specializationFilterGroups(specs.data, careers.data, skills.data, talents.data ?? []);
    const filters = savedFilters.forData(filterGroups, specializationFilterDefault(filterGroups));
    const filterState = filters.state;
    const needle = search.trim().toLowerCase();
    const talentName = (key: string) => talents.data?.find(talent => talent.key === key)?.name ?? key;
    // The search finds a specialization by its name or by any talent in its tree.
    const matches = (spec: Specialization) => (!needle || spec.name.toLowerCase().includes(needle)
        || talentKeys(spec).some(key => talentName(key).toLowerCase().includes(needle))) && matchesFilters(spec, filterGroups, filterState);
    const groups = specializationGroups(character, specs.data, careers.data, career, matches);
    const offered = specializationGroups(character, specs.data, careers.data, career, () => true);
    const count = (list: typeof groups) => new Set(list.flatMap(group => group.specs.map(spec => spec.key))).size;

    const commitAdditional = (type: PendingChange['type'], key: string, before: Character) => {
        const result = changePaidSpecialization({ type, key }, definitions, before);
        setActionError(result.ok ? null : result.message);
        setPending(null);
    };
    const requestAdditional = (type: PendingChange['type'], spec: Specialization) => {
        const before = useCharacterStore.getState().character;
        const plan = planPaidSpecializationChange(before, { type, key: spec.key }, definitions);
        if (!plan.ok) setActionError(plan.message);
        else if (plan.requiresConfirmation) setPending({ type, spec, before, definitions, plan });
        else commitAdditional(type, spec.key, before);
    };
    const choose = (spec: Specialization) => {
        setActionError(null);
        if (startingKey) requestAdditional('purchase', spec);
        else action.request({ type: 'starting-specialization', key: spec.key });
    };
    const confirmPending = () => {
        if (!pending) return;
        if (pending.definitions.careers !== definitions.careers
            || pending.definitions.specializations !== definitions.specializations) {
            setPending(null);
            setActionError(`The definitions changed while this confirmation was open. Review the ${pending.type === 'sell' ? 'sale' : 'purchase'} again.`);
            return;
        }
        commitAdditional(pending.type, pending.spec.key, pending.before);
    };
    const remove = (spec: Specialization) => {
        setActionError(null);
        if (spec.key === startingKey) {
            action.request({ type: 'starting-specialization', key: null });
            return;
        }
        requestAdditional('sell', spec);
    };

    return <div className="page-split justify-center">
        <CharacterChoiceFeedback action={action} />
        <div className="panel split-list">
            <div className="panel-bar">
                <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>Filter</Button>
                <label className="flex-1">
                    <span className="sr-only">Find a specialization</span>
                    <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                        placeholder="Find a specialization" className="w-full border rounded px-2 py-1 text-sm" />
                </label>
                <span className="text-xs hint tabular-nums" aria-label={`${count(groups)} of ${count(offered)} specializations shown`}>
                    {count(groups)}/{count(offered)}
                </span>
                <Button variant="outline" size="sm" title="Back to your default filters" onClick={filters.resetToDefault}>Reset to default</Button>
            </div>
            <FilterSummary groups={filterGroups} state={filterState} onChange={filters.setState} />
            {actionError && <p role="alert" className="error-text p-3">{actionError}</p>}
            <div className="overflow-auto flex-1 min-h-0">
                <table ref={tableRef} aria-label="Specializations" className="data-table">
                    <thead className="table-header"><tr>
                        <th className="table-cell w-[55%]">Name</th>
                        <th className="table-cell-small" title="XP to get it now">XP cost</th>
                        <th className="table-cell-small">Source</th>
                        <th className="table-cell-small w-[40px]"><span className="sr-only">Select</span></th>
                    </tr></thead>
                    {groups.map(group => <tbody key={group.label}>
                        <tr className="table-group-row"><td colSpan={4} className="px-4 py-1 text-xs font-semibold hint">{group.label}</td></tr>
                        {group.specs.map(spec => {
                            const standing = standingOf(spec);
                            const isShown = shown?.key === spec.key;
                            return <tr key={spec.key} data-key={spec.key} onClick={() => setSelectedKey(spec.key)} className={`table-row ${isShown ? 'table-row-selected' : ''}`}>
                                <td className="table-cell font-medium">{spec.name}</td>
                                <td className="table-cell-small">{standing !== 'available' ? '' : startingKey ? getSpecializationPurchaseCost(character, spec, career) : 'Free'}</td>
                                <td className="table-cell-small text-xs hint" title={spec.sources?.join('; ')}>{sourceAbbreviations(spec.sources)}</td>
                                <td className="table-cell-small">{isShown && <button className="icon-button"
                                    title={selection && !selection.ok ? selection.message : standing === 'available' ? 'Select this specialization' : 'Unselect this specialization'}
                                    aria-label={`${standing === 'available' ? 'Select' : 'Remove'} ${spec.name}`}
                                    disabled={selection?.ok === false}
                                    onClick={event => {
                                        event.stopPropagation();
                                        if (standing === 'available') choose(spec);
                                        else remove(spec);
                                    }}>
                                    {standing === 'available' ? <PlusSquare className="w-5 h-5" /> : <MinusSquare className="w-5 h-5" />}
                                </button>}</td>
                            </tr>;
                        })}
                    </tbody>)}
                </table>
                {groups.every(isOwnedGroup) && !offered.every(isOwnedGroup) && <p className="hint p-4">No other specializations match your search and filters.</p>}
                {career && !startingKey && <p className="hint p-4">
                    Pick a specialization in the table to see its skills and talents. Your first specialization is free and comes from
                    your career; more can be bought with XP later, from any career.
                </p>}
                {!career && <p className="hint p-4">Choose a career first. Your starting specialization is one of its specializations.</p>}
            </div>
            {selection && !selection.ok && <p role="alert" className="error-text p-3">{selection.message}</p>}
        </div>
        {shown ? (
            <div ref={cardRef} aria-label="Specialization details" className="card split-detail">
                <SpecializationHeader spec={shown} standing={standingOf(shown)} hasStarting={!!startingKey} careers={definitions.careers} career={career}
                    selection={selection} onChoose={() => choose(shown)} />
                <StatStrip label="Specialization at a glance" columns={4} tiles={[
                    costTile(character, shown, standingOf(shown), career),
                    { label: 'New career skills', value: newCareerSkills(character, shown, definitions).length },
                    { label: 'Force rating', value: forceRatingOf(shown) || '—' },
                    { label: 'Talents', value: shown.talentRows.reduce((sum, row) => sum + row.talents.filter(Boolean).length, 0) },
                ]} />
                <ForceWarning subject="specialization" forceRating={forceRatingOf(shown)} character={character} species={definitions.species} />
                <SpecializationSkills spec={shown} standing={standingOf(shown)} character={character} career={career} definitions={definitions} action={action} />
                <Section title="Talent tree" help={<>
                    <span>Hover a talent to see what it does.</span>
                    <span>Talents are bought on the Talents page once the specialization is yours. The top row is open from the start; after
                        that, a talent opens up once a talent linked to it is bought. Each talent costs the XP shown at the start of its row.</span>
                </>}>
                    <TalentTreePreview specialization={shown} talents={talents.data ?? []} owned={ownedTalents(character, shown)} />
                </Section>
                <Section title="Background">
                    <FormattedDescription description={shown.description} />
                </Section>
                {(shown.sources?.length ?? 0) > 0 && <Section title="Sources">
                    <ul className="text-sm">{shown.sources.map((source, index) => <li key={index}>{source}</li>)}</ul>
                </Section>}
            </div>
        ) : (
            // Nothing to show yet; the empty space keeps the table from moving when a specialization is clicked.
            <div aria-hidden className="card split-detail invisible" />
        )}
        {filtersOpen && <FilterDialog groups={filterGroups} state={filterState} onChange={filters.setState} onClose={() => setFiltersOpen(false)}
            shown={count(groups)} total={count(offered)} hasSavedDefault={filters.hasSavedDefault}
            onSaveDefault={() => filters.saveDefault(filterState)} onForgetSavedDefault={filters.forgetSavedDefault}
            onResetToDefault={filters.resetToDefault} />}
        {pending && <SpecializationConfirmation pending={pending} skills={definitions.skills} onConfirm={confirmPending} onCancel={() => setPending(null)} />}
    </div>;
}

/** Lists what buying or selling a specialization also removes and refunds. */
function SpecializationConfirmation({ pending: { type, spec, plan }, skills, onConfirm, onCancel }: {
    pending: PendingChange; skills: readonly Skill[]; onConfirm: () => void; onCancel: () => void;
}) {
    const selling = type === 'sell';
    const skillName = (key: string) => skills.find(skill => skill.key === key)?.name ?? key;
    const skillRefund = plan.skillsRefunded.reduce((sum, item) => sum + item.xp, 0);
    return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={selling ? 'Sell specialization' : 'Buy specialization'}>
        <div className="dialog max-w-sm">
            <h3 className="dialog-title">{selling ? 'Sell' : 'Buy'} {spec.name}?</h3>
            {plan.removedTalents.length > 0
                && <p>This also removes {plan.removedTalents.length} talent {plan.removedTalents.length === 1 ? 'purchase' : 'purchases'} from the tree.</p>}
            {plan.speciesPicksRemoved.map(key => <p key={key}>
                This removes the free species rank in {skillName(key)}, because it {selling ? 'is' : 'becomes'} a career skill. You can pick another skill on the Species page.
            </p>)}
            {plan.skillsRefunded.map(item => <p key={item.skillKey}>
                This undoes {item.ranks} purchased {skillName(item.skillKey)} {item.ranks === 1 ? 'rank' : 'ranks'} and refunds {item.xp} XP.
            </p>)}
            {selling
                ? <p>Refund {Math.abs(plan.xpChange)} XP, including {plan.talentRefund} XP for talents.</p>
                : <p>{spec.name} costs {plan.xpChange + skillRefund} XP.</p>}
            <div className="dialog-actions">
                <Button variant="outline" onClick={onCancel}>Cancel</Button>
                <Button onClick={onConfirm}>{selling ? 'Yes, sell it' : 'Yes, buy it'}</Button>
            </div>
        </div>
    </div>;
}

/**
 * The table's groups. Until the starting specialization is chosen, only the career's own are offered. Specializations
 * of other careers are grouped by career, so a player looking for, say, a Smuggler specialization finds it. Search and
 * filters never hide the character's own specializations.
 */
function specializationGroups(character: Character, specs: readonly Specialization[], careers: readonly Career[], career: Career | undefined,
    matches: (spec: Specialization) => boolean) {
    const hasStarting = !!getStartingSpecializationKey(character);
    return getSpecializationGroups(character, specs, career).flatMap(group => {
        if (!hasStarting && group.label !== 'Purchased Specializations' && group.label !== 'Career Specializations') return [];
        if (isOwnedGroup(group)) return [{ label: group.label, specs: [...group.specs].sort(byName) }];
        group = { ...group, specs: group.specs.filter(matches) };
        if (group.label !== 'Non-Career Specializations') return [{ label: group.label, specs: [...group.specs].sort(byName) }];
        const others = [...careers].filter(other => other.key !== career?.key).sort(byName);
        return [...others.map(other => ({
            label: `${other.name} specializations`,
            specs: group.specs.filter(spec => other.specializations.includes(spec.key)).sort(byName),
        })), {
            // Custom data can hold specializations that no career lists.
            label: 'Other specializations',
            specs: group.specs.filter(spec => !others.some(other => other.specializations.includes(spec.key))).sort(byName),
        }];
    }).filter(group => group.specs.length > 0);
}

function costTile(character: Character, spec: Specialization, standing: Standing, career?: Career): StatTile {
    if (standing === 'starting') return { label: 'Cost', value: 'Free', note: 'starting' };
    if (standing === 'purchased') return { label: 'Cost', value: 'Owned' };
    if (!getStartingSpecializationKey(character)) return { label: 'Cost', value: 'Free', note: 'as your starting one' };
    const surcharge = getSpecializationSurcharge(spec, career);
    return {
        label: 'Cost', value: `${getSpecializationPurchaseCost(character, spec, career)} XP`,
        note: surcharge ? `incl. ${surcharge} outside your career` : spec.universal ? 'universal' : undefined,
    };
}

/** Skills this specialization makes career skills that the career, species and other specializations don't already. */
function newCareerSkills(character: Character, spec: Specialization, definitions: Definitions): string[] {
    const without = { ...character, specializations: character.specializations.map(key => key === spec.key ? '' : key) };
    const membership = resolveCareerSkillKeys(without, definitions);
    const known = membership.ok ? membership.keys : new Set<string>();
    return spec.careerSkills.filter(key => !known.has(key));
}

function ownedTalents(character: Character, spec: Specialization): Set<string> {
    const sheet = character.talents.find(item => item.specializationKey === spec.key);
    return new Set(sheet?.talents.map(talent => `${talent.row},${talent.col}`) ?? []);
}

function SpecializationHeader({ spec, standing, hasStarting, careers, career, selection, onChoose }: {
    /** Whether it can be chosen or bought now, and if not, why. */
    selection: { ok: true } | { ok: false; message: string } | null; onChoose: () => void;
    spec: Specialization; standing: Standing; hasStarting: boolean; careers: readonly Career[]; career?: Career;
}) {
    const homes = careers.filter(item => item.specializations.includes(spec.key)).map(item => item.name).sort();
    const origin = spec.universal
        ? 'Universal: open to every career at the normal price.'
        : career?.specializations.includes(spec.key) ? `One of the ${career.name} specializations.`
            : homes.length > 0 ? `From the ${homes.join(' and ')} ${homes.length === 1 ? 'career' : 'careers'}.` : null;
    return <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title">{spec.name}</h2>
            {standing === 'available' && <Button size="sm" disabled={!selection?.ok} title={selection && !selection.ok ? selection.message : undefined}
                onClick={onChoose}>{hasStarting ? 'Buy' : 'Choose'} {spec.name}</Button>}
        </div>
        {standing === 'starting' && <p className="text-sm text-primary font-medium">Your starting specialization</p>}
        {standing === 'purchased' && <p className="text-sm text-primary font-medium">Yours, bought with XP</p>}
        {standing === 'available' && <div className="text-sm hint flex flex-wrap items-center gap-1.5">
            Not yours
            <InfoToggle topic="choosing a specialization">
                {hasStarting ? <>
                    <span>Buy it with the button above or the <PlusSquare aria-hidden className="inline w-3.5 h-3.5 icon-button" /> in its table row.</span>
                    <span>Each specialization costs 10 XP times the number of specializations you would then have, plus 10 XP if it
                        isn't from your career. Universal specializations count as part of every career.</span>
                </> : <>
                    <span>Choose it as your starting specialization with the button above or the <PlusSquare aria-hidden className="inline w-3.5 h-3.5 icon-button" />
                        in its table row. It's free, and you then pick free ranks in its skills here.</span>
                    <span>More specializations, from any career, can be bought with XP afterwards.</span>
                </>}
            </InfoToggle>
        </div>}
        {origin && <p className="text-sm hint">{origin}</p>}
    </header>;
}

function SpecializationSkills({ spec, standing, character, career, definitions, action }: {
    spec: Specialization; standing: Standing; character: Character; career?: Career; definitions: Definitions; action: CharacterChoiceAction;
}) {
    const startingKey = getStartingSpecializationKey(character);
    // Free ranks are picked for the starting specialization; before that choice, a career specialization shows them unticked.
    const picks = standing === 'starting' || (!startingKey && !!career?.specializations.includes(spec.key));
    const allowance = getFreeSkillAllowance(character, 'starting-specialization', definitions);
    const preview = getFreeSkillAllowance({ ...character, specializations: [spec.key] }, 'starting-specialization', definitions);
    const fresh = new Set(newCareerSkills(character, spec, definitions));
    const help = <>
        <span>A specialization's skills become career skills, so each rank costs 5 XP less.</span>
        <span>The starting specialization also gives a free rank in {preview.allowance} of them. Free ranks from your species, career and
            specialization together can't take a skill above rank 2.</span>
    </>;
    if (spec.careerSkills.length === 0) return <Section title="Career skills" help={help}>
        <p className="text-sm hint">This specialization adds no career skills.</p>
    </Section>;
    const rows = spec.careerSkills
        .map(key => ({ key, skill: definitions.skills.find(item => item.key === key) }))
        .sort((a, b) => (a.skill?.name ?? a.key).localeCompare(b.skill?.name ?? b.key));
    return <Section title="Career skills" help={help}>
        {standing === 'starting' && <FreeRanksLeft remaining={allowance.remaining} total={allowance.allowance} />}
        {picks && standing !== 'starting' && <p className="text-sm hint">{preview.allowance} free ranks once chosen.</p>}
        <ul className="grid grid-cols-2 gap-x-6 text-sm">
            {rows.map(({ key, skill }) => {
                const saved = character.skills.find(item => item.key === key);
                const speciesRanks = saved?.rank.speciesRanks ?? 0;
                const name = skill?.name ?? key;
                const label = <span>
                    {name} {skill?.charKey && <span className="text-xs hint">({CHARACTERISTIC_SHORT[skill.charKey] ?? skill.charKey})</span>}
                    {standing === 'available' && <span className={`block text-xs ${fresh.has(key) ? 'text-primary' : 'hint'}`}>
                        {fresh.has(key) ? 'New career skill' : 'Already a career skill'}</span>}
                    {speciesRanks > 0 && <span className="block text-xs hint">Rank {speciesRanks} from your species</span>}
                </span>;
                if (!picks) return <li key={key} className="list-row px-0">{label}</li>;
                const checked = standing === 'starting' && (saved?.rank.specializationRanks ?? 0) === 1;
                const choice = { type: 'free-skill', source: 'starting-specialization', sourceKey: spec.key, skillKey: key, selected: !checked } as const;
                const plan = standing === 'starting' ? planCharacterChoice(character, choice, definitions) : null;
                return <li key={key} className="list-row px-0">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" aria-label={`Free starting-specialization rank in ${name}`}
                            checked={checked} disabled={!plan?.ok} title={plan && !plan.ok ? plan.message : undefined}
                            onChange={() => action.request(choice)} />
                        {label}
                    </label>
                </li>;
            })}
        </ul>
        {picks && !startingKey && <p className="font-medium">Please choose your starting specialization.</p>}
    </Section>;
}
