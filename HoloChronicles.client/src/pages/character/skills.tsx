import { useState } from 'react';
import { LoadError } from '@/components/ui/loadError';
import { Button } from '@/components/ui/button';
import { Check, Minus, Plus } from 'lucide-react';
import type { Skill } from '@/types/skill';
import type { Career } from '@/types/career';
import type { Character, CharacterSkill } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import type { Species } from '@/types/species';
import type { Characteristic } from '@/types/characteristic';
import type { CharacteristicKey } from '@/types/character';
import { getCharacteristicKey } from '@/domain/character/derivedStats';
import { getCharacterSpecies } from '@/domain/character/species';
import { CharacteristicStrip } from './characteristicStrip';
import * as diceIcons from '@/components/ui/diceIcons';
import { InfoToggle } from '@/components/character/detailCard';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { useCharacterStore } from '@/stores/characterStore';
import { useDiceStore } from '@/stores/diceStore';
import { createPool, DEFAULT_DIFFICULTY } from '@/domain/dice/dice';
import { getSkillDicePool, getSkillFreeRanks, getSkillTotalRanks, getSkillTrainingRank, planSkillPurchaseChange, type SkillDefinitions } from '@/domain/character/skills';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import { CHARACTERISTIC_SHORT, skillGroup, type SkillGroup } from './skillGroups';
import {
    useCachedData,
    SKILLS_API_KEY, SKILLS_CACHE_KEY,
    CAREERS_API_KEY, CAREERS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY,
    SPECIES_API_KEY, SPECIES_CACHE_KEY,
    CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY,
} from '@/pages/utils/fetcher';

/** General fills the left column; the three shorter groups share the right one. */
const COLUMNS: SkillGroup[][] = [['General'], ['Social', 'Combat', 'Knowledge']];

export default function Skills() {
    const character = useCharacterStore(state => state.character);
    const adjustSkillPurchase = useCharacterStore(state => state.adjustSkillPurchase);
    const adjustCharacteristicPurchase = useCharacterStore(state => state.adjustCharacteristicPurchase);
    const [highlight, setHighlight] = useState<CharacteristicKey | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [careerOnly, setCareerOnly] = useState(false);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const specializations = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const characteristics = useCachedData<Characteristic[]>(CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY);

    if (skills.loading || careers.loading || specializations.loading || species.loading || characteristics.loading) return <p>Loading…</p>;
    if (skills.error) return <LoadError sources={[skills]} />;
    if (!skills.data) return <p role="alert" className="error-text">Skill definitions are missing. No edits have been applied.</p>;

    const definitions: SkillDefinitions = {
        skills: skills.data,
        careers: careers.data ?? [],
        specializations: specializations.data ?? [],
        species: species.data ?? [],
    };
    const membership = resolveCareerSkillKeys(character, definitions);
    const careerKeys = membership.ok ? membership.keys : new Set<string>();
    const changePurchase = (key: string, delta: 1 | -1) => {
        const result = adjustSkillPurchase(key, delta, definitions);
        setActionError(result.ok ? null : result.message);
    };
    const ownSpecies = getCharacterSpecies(character, species.data ?? []);
    const changeCharacteristic = (key: CharacteristicKey, delta: 1 | -1) => {
        if (!ownSpecies) return;
        const result = adjustCharacteristicPurchase(key, delta, ownSpecies);
        setActionError(result.ok ? null : result.message);
    };
    const byGroup = (group: SkillGroup) => skills.data!
        .filter(skill => skillGroup(skill) === group && (!careerOnly || careerKeys.has(skill.key)))
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="page skills-page">
            <LoadError sources={[careers, specializations, species, characteristics]} />
            {actionError && <p role="alert" className="error-text">{actionError}</p>}
            {!ownSpecies && <p role="alert" className="callout text-sm">
                {character.species ? 'The selected species definitions are missing, so characteristics can\'t be bought.'
                    : 'Choose a species to buy characteristics.'}
            </p>}
            <CharacteristicStrip character={character} species={ownSpecies} onChange={changeCharacteristic} onHighlight={setHighlight}
                definitions={Array.isArray(characteristics.data) ? characteristics.data : []} />
            {/* Both columns hold the same number of skills, but the right one has two more headings. The notes above
                General take up that space, so the columns end on the same line with every row the same height.
                Side by side, the two equal columns share the page width; on a narrow window there is one, as wide as its content. */}
            <div className="skill-columns">
                {COLUMNS.map((column, index) => <div key={column.join()} className="flex flex-col gap-4">
                    {index === 0 && <SkillNotes careerOnly={careerOnly} onCareerOnly={setCareerOnly}
                        hasGearRanks={character.skills.some(skill => skill.rank.gearRanks)} />}
                    {column.map(group => <SkillTable key={group} group={group} skills={byGroup(group)} character={character}
                        definitions={definitions} careerKeys={careerKeys} onChange={changePurchase} highlight={highlight} />)}
                </div>)}
            </div>
        </div>
    );
}

/**
 * How buying works, the career filter, the key to the rank boxes and the rank limits, read first, in the space the right
 * column spends on headings.
 */
function SkillNotes({ careerOnly, onCareerOnly, hasGearRanks }: {
    careerOnly: boolean; onCareerOnly: (value: boolean) => void; hasGearRanks: boolean;
}) {
    return <section aria-label="Notes" className="panel skill-notes px-4 py-2 flex flex-col justify-center gap-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            {/* The sidebar already names the page, so the heading is there for screen readers only. */}
            <h1 className="sr-only">Skills and characteristics</h1>
            <span className="flex items-center gap-1.5 text-sm font-semibold">
                How buying works
                <InfoToggle topic="buying characteristics and skills" wide>
                    <span className="font-semibold">Characteristics</span>
                    <span>Raising a characteristic costs 10 XP times the new rating: going from 2 to 3 costs 30 XP. No characteristic
                        can be bought above 5, and only during character creation. After creation, talents such as Dedication can
                        raise one up to a maximum of 6. Cybernetics allow you to surpass your natural limits, raising the maximum one step further, to 7.</span>
                    <span>A characteristic sets the dice for every skill that uses it, so one point there improves several skills at
                        once. Pointing at a characteristic highlights its skills.</span>
                    <span className="font-semibold">Skills</span>
                    <span>Each rank costs 5 XP times the new rank: rank 1 costs 5 XP, rank 2 costs 10 XP, and so on. Skills that
                        aren't career skills cost 5 XP more per rank.</span>
                    <span>Some species can train a skill further during character creation: Corellian Humans can take Piloting to
                        rank 3, for instance.</span>
                    <span>The dice show the pool for a check: the higher of skill rank and characteristic sets the number of dice,
                        and the lower one sets how many of them are upgraded to proficiency dice. Click them to roll.</span>
                    <span>On both, the minus button undoes the highest bought rank and refunds what it cost, and the ⓘ next to a
                        name tells what it covers.</span>
                </InfoToggle>
            </span>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={careerOnly} onChange={event => onCareerOnly(event.target.checked)} />
                Only career skills
            </label>
        </div>
        <p className="flex flex-wrap items-center gap-3 hint" aria-hidden>
            <span className="flex items-center gap-1"><span className="rank-pip rank-pip-free" /> free rank</span>
            <span className="flex items-center gap-1"><span className="rank-pip rank-pip-bought" /> bought rank</span>
            <span className="flex items-center gap-1"><span className="rank-pip rank-pip-cyber" /> raised by cybernetics</span>
            {hasGearRanks && <span className="flex items-center gap-1"><span className="rank-pip rank-pip-gear" /> from gear</span>}
        </p>
        <p className="hint">During character creation no skill can be trained above rank 2, unless a species ability allows more.
            Afterwards, the limit is rank 5, or 6 with a cybernetic implant.</p>
    </section>;
}

function SkillTable({ group, skills, character, definitions, careerKeys, onChange, highlight }: {
    group: SkillGroup; skills: Skill[]; character: Character; definitions: SkillDefinitions; careerKeys: ReadonlySet<string>;
    onChange: (key: string, delta: 1 | -1) => void;
    /** The characteristic being pointed at in the strip above, whose skills light up. */
    highlight: CharacteristicKey | null;
}) {
    if (skills.length === 0) return null;
    return <div className="panel">
        <table className="data-table" aria-label={`${group} skills`}>
            <thead className="table-header"><tr>
                <th className="table-cell-small text-left">{group}</th>
                <th className="table-cell-small w-12 text-center px-1" title="Career skills cost 5 XP less per rank">Career</th>
                <th className="table-cell-small w-35 text-center pl-0 pr-6">Rank</th>
                <th className="table-cell-small w-24 text-center px-1 whitespace-nowrap">Next rank</th>
                <th className="table-cell-small w-36 text-left">Dice pool</th>
            </tr></thead>
            <tbody>{skills.map(skill => <SkillRow key={skill.key} skill={skill} character={character} definitions={definitions}
                isCareer={careerKeys.has(skill.key)} onChange={onChange} highlight={highlight} />)}</tbody>
        </table>
    </div>;
}

function SkillRow({ skill, character, definitions, isCareer, onChange, highlight }: {
    skill: Skill; character: Character; definitions: SkillDefinitions; isCareer: boolean; onChange: (key: string, delta: 1 | -1) => void;
    highlight: CharacteristicKey | null;
}) {
    const increase = planSkillPurchaseChange(character, { key: skill.key, delta: 1 }, definitions);
    const decrease = planSkillPurchaseChange(character, { key: skill.key, delta: -1 }, definitions);
    const pool = getSkillDicePool(character, skill);
    const openRoll = useDiceStore(state => state.openRoll);
    const saved = character.skills.find(item => item.key === skill.key);
    const charKey = saved?.charKeyOverride ?? skill.charKey;
    const highlighted = !!highlight && getCharacteristicKey(charKey) === highlight;
    return <tr className={highlighted ? 'skill-row skill-row-highlight' : 'skill-row'}>
        <th scope="row" className="table-cell-small text-left font-medium whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
                {skill.name} <span className="text-xs font-normal hint">({CHARACTERISTIC_SHORT[charKey] ?? charKey})</span>
                <InfoToggle topic={skill.name} wide>
                    <span className="font-semibold">{skill.name}</span>
                    {skill.description ? <FormattedDescription description={skill.description} /> : <span className="hint">No description.</span>}
                </InfoToggle>
            </span>
        </th>
        <td className="table-cell-small text-center">{isCareer && <Check aria-label="Career skill" className="w-4 h-4 inline text-success" />}</td>
        {/* The space on the right is for a rank from cybernetics. */}
        <td className="table-cell-small pl-0 pr-6">
            <div className="relative w-fit mx-auto flex items-center gap-1.5">
                <Button size="icon" variant="step" className="w-6 h-6" aria-label={'Undo ' + skill.name + ' purchase'}
                    title={decrease.ok ? 'Refund ' + -decrease.xpChange + ' XP' : decrease.message}
                    disabled={!decrease.ok} onClick={() => onChange(skill.key, -1)}><Minus className="w-3.5 h-3.5" /></Button>
                <RankPips skill={saved} />
                <span className="sr-only" aria-label={skill.name + ' total ranks'}>{getSkillTotalRanks(saved)}</span>
                <Button size="icon" variant="step" className="w-6 h-6" aria-label={'Increase ' + skill.name}
                    title={increase.ok ? 'Costs ' + increase.xpChange + ' XP' : increase.message}
                    disabled={!increase.ok} onClick={() => onChange(skill.key, 1)}><Plus className="w-3.5 h-3.5" /></Button>
                <CyberPips name={skill.name} count={saved?.rank.cyberRanks ?? 0} />
            </div>
        </td>
        <td className="table-cell-small text-xs text-center px-1 whitespace-nowrap">
            {increase.ok
                ? <span>{increase.xpChange} XP</span>
                : increase.code === 'insufficient-xp'
                    ? <span className="error-text" title={increase.message}>Not enough XP</span>
                    : <span className="hint" title={increase.message}>—</span>}
        </td>
        <td className="table-cell-small text-left">
            {pool.ok ? (
                <button type="button" className="dice-pool-button" aria-label={`Roll ${skill.name}`} title={`Roll ${skill.name}`}
                    onClick={() => openRoll({ label: skill.name,
                        pool: createPool({ proficiency: pool.proficiency, ability: pool.ability, difficulty: DEFAULT_DIFFICULTY }) })}>
                    <span className="flex items-center dice-pool" role="img" aria-label={`${skill.name} dice pool: ${pool.proficiency} proficiency, ${pool.ability} ability`}>
                        {Array.from({ length: pool.proficiency }, (_, index) => <diceIcons.proficiencyIcon key={'p' + index} />)}
                        {Array.from({ length: pool.ability }, (_, index) => <diceIcons.abilityIcon key={'a' + index} />)}
                    </span>
                </button>
            ) : <span role="alert" className="error-text text-xs">{pool.message}</span>}
        </td>
    </tr>;
}

/** One box per trained rank, as on the printed character sheet, coloured by where the rank came from. */
function RankPips({ skill }: { skill: CharacterSkill | undefined }) {
    const trained = getSkillTrainingRank(skill);
    const free = getSkillFreeRanks(skill);
    const gear = skill?.rank.gearRanks ?? 0;
    const bought = skill?.rank.purchasedRanks ?? 0;
    const pips = Array.from({ length: Math.max(5, trained) }, (_, index) =>
        index >= trained + gear ? 'rank-pip' : index >= trained ? 'rank-pip rank-pip-gear' : index < free ? 'rank-pip rank-pip-free' : 'rank-pip rank-pip-bought');
    const parts = [free && `${free} free`, bought && `${bought} bought`, gear && `+${gear} from gear`].filter(Boolean).join(', ');
    return <span className="flex gap-0.5" title={`Trained rank ${trained}${parts ? `: ${parts}` : ''}`}>
        {pips.map((className, index) => <span key={index} className={className} />)}
    </span>;
}

/** Extra boxes for ranks from cybernetics, beside the buttons and taking no space, so the buttons line up in every row. */
function CyberPips({ name, count }: { name: string; count: number }) {
    if (count <= 0) return null;
    return <span role="img" aria-label={`${name}: +${count} from cybernetics`} title={`+${count} from cybernetics`}
        className="absolute left-full ml-1 flex gap-0.5">
        {Array.from({ length: count }, (_, index) => <span key={index} className="rank-pip rank-pip-cyber" />)}
    </span>;
}
