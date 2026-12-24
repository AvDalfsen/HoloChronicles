import { useEffect, useRef, useState } from 'react';
import type { Career } from '@/types/career';
import type { Character } from '@/types/character';
import type { Skill } from '@/types/skill';
import type { Specialization } from '@/types/specialization';
import type { Species } from '@/types/species';
import { CHARACTERISTIC_SHORT } from './skillGroups';
import { useCharacterStore } from '@/stores/characterStore';
import { PlusSquare } from 'lucide-react';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { bookLine, BOOK_LINES, sourceAbbreviations, sourceBook } from '@/lib/sourceBooks';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/loadError';
import { FilterDialog, FilterSummary, usePersistentFilters } from '@/components/ui/filterPanel';
import { matchesFilters } from '@/lib/filters';
import { careerFilterGroups } from './careerFilters';
import { CharacterChoiceFeedback } from '@/components/character/choiceConfirmation';
import { ForceWarning } from '@/components/character/forceWarning';
import { Comparison, FreeRanksLeft, InfoToggle, Section, signed, StatStrip, type Change } from '@/components/character/detailCard';
import { useCharacterChoiceAction, type CharacterChoiceAction } from '@/features/character/useCharacterChoiceAction';
import { getFreeSkillAllowance, planCharacterChoice } from '@/domain/character/careerChoices';
import { getStartingSpecializationKey } from '@/domain/character/specializationSelections';
import {
    useCachedData, CAREERS_API_KEY, CAREERS_CACHE_KEY, SKILLS_API_KEY, SKILLS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY, SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';
import { useArrowKeys } from '@/lib/useArrowKeys';

const freeRanksOf = (career: Career) => career.freeRanks ?? 4;
const forceRatingOf = (career: Career) => career.attributes?.forceRating ?? career.forceRating ?? 0;
const lineOf = (career: Career) => bookLine(sourceBook(career.sources?.[0] ?? ''));

interface Definitions {
    careers: Career[];
    skills: Skill[];
    specializations: Specialization[];
    species: Species[];
}

export default function Careers() {
    const character = useCharacterStore(state => state.character);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const savedFilters = usePersistentFilters('careers');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const specializations = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const definitions: Definitions = { careers: careers.data ?? [], skills: skills.data ?? [], specializations: specializations.data ?? [], species: species.data ?? [] };
    const action = useCharacterChoiceAction(definitions);

    // Each career is read from the top; keeping the previous career's scroll position helps no one.
    const cardRef = useRef<HTMLDivElement>(null);
    const shownKey = selectedKey ?? character.career;
    useEffect(() => {
        if (cardRef.current) cardRef.current.scrollTop = 0;
    }, [shownKey]);
    const tableRef = useRef<HTMLTableElement>(null);
    useArrowKeys(tableRef, shownKey, setSelectedKey);

    if (careers.loading || skills.loading || specializations.loading || species.loading) return <p>Loading…</p>;
    if (careers.error || skills.error || specializations.error) return <LoadError sources={[careers, skills, specializations]} />;
    if (!careers.data || !skills.data || !specializations.data) return <p role="alert" className="error-text">Data missing.</p>;

    const current = careers.data.find(career => career.key === character.career);
    const selected = careers.data.find(career => career.key === selectedKey) ?? current;
    const isCurrent = !!selected && selected.key === character.career;
    const allowance = getFreeSkillAllowance(character, 'career', definitions);
    const selection = selected && !isCurrent ? planCharacterChoice(character, { type: 'career', key: selected.key }, definitions) : null;
    const filterGroups = careerFilterGroups(careers.data, skills.data, specializations.data);
    const filters = savedFilters.forData(filterGroups);
    const filterState = filters.state;
    const needle = search.trim().toLowerCase();
    // Your own career always stays in the list.
    const shownCareers = careers.data.filter(career => career.key === character.career
        || ((!needle || career.name.toLowerCase().includes(needle)) && matchesFilters(career, filterGroups, filterState)));
    const groups = BOOK_LINES.map(line => ({
        line,
        careers: shownCareers.filter(career => lineOf(career) === line).sort((a, b) => a.name.localeCompare(b.name)),
    })).filter(group => group.careers.length > 0);

    return (
        <div className="page-split justify-center">
            <CharacterChoiceFeedback action={action} />
            <div className="panel split-list">
                <div className="panel-bar">
                    <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>Filter</Button>
                    <label className="flex-1">
                        <span className="sr-only">Find a career</span>
                        <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                            placeholder="Find a career" className="w-full border rounded px-2 py-1 text-sm" />
                    </label>
                    <span className="text-xs hint tabular-nums" aria-label={`${shownCareers.length} of ${careers.data.length} careers shown`}>
                        {shownCareers.length}/{careers.data.length}
                    </span>
                    <Button variant="outline" size="sm" title="Back to your default filters" onClick={filters.resetToDefault}>Reset to default</Button>
                </div>
                <FilterSummary groups={filterGroups} state={filterState} onChange={filters.setState} />
                <div className="overflow-auto flex-1 min-h-0">
                    <table ref={tableRef} className="data-table" aria-label="Careers">
                        <thead className="table-header"><tr>
                            <th className="table-cell w-[40%]">Name</th>
                            <th className="table-cell-small" title="Career skills you get a free rank in">Free ranks</th>
                            <th className="table-cell-small">Force rating</th>
                            <th className="table-cell-small">Source</th>
                            <th className="table-cell-small w-[40px]"><span className="sr-only">Select</span></th>
                        </tr></thead>
                        {groups.map(group => <tbody key={group.line}>
                            <tr className="table-group-row"><td colSpan={5} className="px-4 py-1 text-xs font-semibold hint">{group.line}</td></tr>
                            {group.careers.map(career => (
                                <tr key={career.key} data-key={career.key} onClick={() => setSelectedKey(career.key)} className={`table-row ${selected?.key === career.key ? 'table-row-selected' : ''}`}>
                                    <td className="table-cell font-medium">
                                        {career.name}
                                        {career.key === character.career && <span className="ml-2 text-xs font-normal text-primary">(yours)</span>}
                                    </td>
                                    <td className="table-cell-small">{career.key === character.career ? allowance.allowance : freeRanksOf(career)}</td>
                                    <td className="table-cell-small">{forceRatingOf(career) || '—'}</td>
                                    <td className="table-cell-small text-xs hint" title={career.sources?.join('; ')}>{sourceAbbreviations(career.sources)}</td>
                                    <td className="table-cell-small">
                                        {selected?.key === career.key && career.key !== character.career && (
                                            <button className="icon-button" title={selection && !selection.ok ? selection.message : 'Select this career'}
                                                aria-label={'Select ' + career.name} disabled={!selection?.ok}
                                                onClick={event => { event.stopPropagation(); action.request({ type: 'career', key: career.key }); }}>
                                                <PlusSquare className="w-5 h-5" />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>)}
                    </table>
                    {shownCareers.length === 0 && <p className="hint p-4">No careers match your search and filters.</p>}
                </div>
                {selection && !selection.ok && <p role="alert" className="error-text p-3">{selection.message}</p>}
            </div>
            {filtersOpen && <FilterDialog groups={filterGroups} state={filterState} onChange={filters.setState} onClose={() => setFiltersOpen(false)}
                shown={shownCareers.length} total={careers.data.length} hasSavedDefault={filters.hasSavedDefault}
                onSaveDefault={() => filters.saveDefault(filterState)} onForgetSavedDefault={filters.forgetSavedDefault}
                onResetToDefault={filters.resetToDefault} />}
            {selected ? (
                <div ref={cardRef} aria-label="Career details" className="card split-detail">
                    <header className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="card-title">{selected.name}</h2>
                            {!isCurrent && <Button size="sm" disabled={!selection?.ok} title={selection && !selection.ok ? selection.message : undefined}
                                onClick={() => action.request({ type: 'career', key: selected.key })}>Choose {selected.name}</Button>}
                        </div>
                        {isCurrent
                            ? <p className="text-sm text-primary font-medium">Your career</p>
                            : <div className="text-sm hint flex flex-wrap items-center gap-1.5">
                                Not your career
                                <InfoToggle topic="choosing a career">
                                    Choose it with the button above or the <PlusSquare aria-hidden className="inline w-3.5 h-3.5 icon-button" /> in its table row,
                                    then pick its free skill ranks here.
                                </InfoToggle>
                            </div>}
                    </header>
                    <StatStrip label="Career at a glance" columns={4} tiles={[
                        { label: 'Career skills', value: selected.careerSkills.length },
                        { label: 'Free ranks', value: isCurrent ? allowance.allowance : freeRanksOf(selected) },
                        { label: 'Force rating', value: forceRatingOf(selected) || '—' },
                        { label: 'Specializations', value: selected.specializations.length },
                    ]} />
                    <ForceWarning subject="career" forceRating={forceRatingOf(selected)} character={character} species={definitions.species} />
                    {!isCurrent && current && <Comparison label="Compared with career" currentName={current.name}
                        changes={careerChanges(selected, current, definitions.skills)} sameText="Same career skills, free ranks and Force rating." />}
                    <CareerSkills career={selected} character={character} isCurrent={isCurrent} definitions={definitions} action={action} />
                    <CareerSpecializations career={selected} character={character} definitions={definitions} />
                    <Section title="Background">
                        <FormattedDescription description={selected.description} />
                    </Section>
                    {(selected.sources?.length ?? 0) > 0 && <Section title="Sources">
                        <ul className="text-sm">{selected.sources!.map((source, index) => <li key={index}>{source}</li>)}</ul>
                    </Section>}
                </div>
            ) : (
                <div className="card flex-1 max-w-3xl h-fit hint">
                    Pick a career in the table to see what it offers. Your career decides which skills are cheaper for you to train,
                    which of them you get a free rank in, and which specializations you can start with.
                </div>
            )}
        </div>
    );
}

/** What switching from the current career to this one changes. */
function careerChanges(career: Career, current: Career, skills: readonly Skill[]): Change[] {
    const name = (key: string) => skills.find(skill => skill.key === key)?.name ?? key;
    const changes: Change[] = [];
    const freeRanks = freeRanksOf(career) - freeRanksOf(current);
    if (freeRanks) changes.push({ text: `${signed(freeRanks)} free ${Math.abs(freeRanks) === 1 ? 'rank' : 'ranks'}`, gain: freeRanks > 0 });
    const force = forceRatingOf(career) - forceRatingOf(current);
    if (force) changes.push({ text: `${signed(force)} Force rating`, gain: force > 0 });
    for (const key of career.careerSkills) if (!current.careerSkills.includes(key)) changes.push({ text: `gains ${name(key)}`, gain: true });
    for (const key of current.careerSkills) if (!career.careerSkills.includes(key)) changes.push({ text: `loses ${name(key)}`, gain: false });
    return changes;
}

function CareerSkills({ career, character, isCurrent, definitions, action }: {
    career: Career; character: Character; isCurrent: boolean; definitions: Definitions; action: CharacterChoiceAction;
}) {
    const allowance = getFreeSkillAllowance(character, 'career', definitions);
    const skills = career.careerSkills
        .map(key => ({ key, skill: definitions.skills.find(item => item.key === key) }))
        .sort((a, b) => (a.skill?.name ?? a.key).localeCompare(b.skill?.name ?? b.key));
    return <Section title="Career skills" help={<>
        <span>Career skills cost 5 XP per new rank (5 × the rank); other skills cost 5 XP more.</span>
        <span>Free ranks from your species, career and specialization together can't take a skill above rank 2.</span>
    </>}>
        {isCurrent
            ? <FreeRanksLeft remaining={allowance.remaining} total={allowance.allowance} />
            : <p className="text-sm hint">{freeRanksOf(career)} free ranks once chosen.</p>}
        <ul className="grid grid-cols-2 gap-x-6 text-sm">
            {skills.map(({ key, skill }) => {
                const saved = character.skills.find(item => item.key === key);
                const checked = (saved?.rank.careerRanks ?? 0) === 1;
                const speciesRanks = saved?.rank.speciesRanks ?? 0;
                const name = skill?.name ?? key;
                const label = <span>
                    {name} {skill?.charKey && <span className="text-xs hint">({CHARACTERISTIC_SHORT[skill.charKey] ?? skill.charKey})</span>}
                    {speciesRanks > 0 && <span className="block text-xs hint">Rank {speciesRanks} from your species</span>}
                </span>;
                if (!isCurrent) return <li key={key} className="list-row px-0">{label}</li>;
                const choice = { type: 'free-skill' as const, source: 'career' as const, sourceKey: career.key, skillKey: key, selected: !checked };
                const plan = planCharacterChoice(character, choice, definitions);
                return <li key={key} className="list-row px-0">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" aria-label={'Free career rank in ' + name}
                            checked={checked} disabled={!plan.ok} title={plan.ok ? undefined : plan.message}
                            onChange={() => action.request(choice)} />
                        {label}
                    </label>
                </li>;
            })}
        </ul>
    </Section>;
}

/** The specializations a character of this career can start with, and the extra career skills each one brings. */
function CareerSpecializations({ career, character, definitions }: { career: Career; character: Character; definitions: Definitions }) {
    const startingKey = career.key === character.career ? getStartingSpecializationKey(character) : null;
    const skillName = (key: string) => definitions.skills.find(skill => skill.key === key)?.name ?? key;
    const specs = career.specializations
        .map(key => definitions.specializations.find(spec => spec.key === key))
        .filter((spec): spec is Specialization => !!spec)
        .sort((a, b) => a.name.localeCompare(b.name));
    if (specs.length === 0) return null;
    return <Section title="Specializations" help={<span>
        You choose your starting specialization on the Specializations page. Its skills become career skills too, and you get a free
        rank in two of them. Specializations from other careers can be bought later, for more XP.
    </span>}>
        <ul className="space-y-2">
            {specs.map(spec => <li key={spec.key} className="text-sm">
                <span className="font-medium">{spec.name}</span>
                {spec.key === startingKey && <span className="ml-2 text-xs text-primary">(your starting specialization)</span>}
                {(spec.sources?.length ?? 0) > 0 && <span className="ml-2 text-xs hint" title={spec.sources!.join('; ')}>{sourceAbbreviations(spec.sources)}</span>}
                <span className="block hint">{spec.careerSkills.map(skillName).join(', ')}</span>
            </li>)}
        </ul>
    </Section>;
}
