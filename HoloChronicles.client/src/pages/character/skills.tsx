import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Minus, Plus } from 'lucide-react';
import type { Skill } from '@/types/skill';
import type { Career } from '@/types/career';
import type { Character, CharacterSkill } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import type { Species } from '@/types/species';
import * as diceIcons from '@/components/ui/diceIcons';
import { InfoToggle } from '@/components/character/detailCard';
import { CyberBox } from '@/components/character/cyberBox';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { useCharacterStore } from '@/stores/characterStore';
import { getSkillDicePool, getSkillTotalRanks, getSkillTrainingRank, planSkillPurchaseChange, type SkillDefinitions } from '@/domain/character/skills';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import { getExperienceSummary } from '@/domain/character/experience';
import { CHARACTERISTIC_SHORT, skillGroup, type SkillGroup } from './skillGroups';
import {
    useCachedData,
    SKILLS_API_KEY, SKILLS_CACHE_KEY,
    CAREERS_API_KEY, CAREERS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY,
    SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';

/** General fills the left column; the three shorter groups share the right one. */
const COLUMNS: SkillGroup[][] = [['General'], ['Social', 'Combat', 'Knowledge']];

export default function Skills() {
    const character = useCharacterStore(state => state.character);
    const adjustSkillPurchase = useCharacterStore(state => state.adjustSkillPurchase);
    const [actionError, setActionError] = useState<string | null>(null);
    const [careerOnly, setCareerOnly] = useState(false);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const specializations = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);

    if (skills.loading || careers.loading || specializations.loading || species.loading) return <p>Loading…</p>;
    if (skills.error || !skills.data) {
        return <p role="alert" className="error-text">{skills.error || 'Skill definitions are missing. No edits have been applied.'}</p>;
    }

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
    const byGroup = (group: SkillGroup) => skills.data!
        .filter(skill => skillGroup(skill) === group && (!careerOnly || careerKeys.has(skill.key)))
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="page">
            <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <h1 className="page-title flex items-center gap-2">
                    Skills
                    <InfoToggle topic="buying skill ranks">
                        <span>Each rank costs 5 XP times the new rank: rank 1 costs 5 XP, rank 2 costs 10 XP, and so on. Skills that
                            aren't career skills cost 5 XP more per rank.</span>
                        <span>The minus button undoes the highest bought rank and refunds what it cost.</span>
                        <span>The dice show the pool for a check: the higher of skill rank and characteristic sets the number of dice,
                            and the lower one sets how many of them are upgraded to proficiency dice.</span>
                        <span>The ⓘ next to a skill tells what it covers.</span>
                    </InfoToggle>
                </h1>
                <p className="text-sm"><span className="font-semibold">{getExperienceSummary(character).available}</span> XP available</p>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={careerOnly} onChange={event => setCareerOnly(event.target.checked)} />
                    Only career skills
                </label>
            </header>
            {(careers.error || specializations.error) && (
                <p role="alert" className="error-text">{careers.error || specializations.error}</p>
            )}
            {actionError && <p role="alert" className="error-text">{actionError}</p>}
            {/* Both columns hold the same number of skills, but the right one has two more headings. The notes above
                General take up that space, so the columns end on the same line with every row the same height. */}
            <div className="grid xl:grid-cols-2 gap-x-8 gap-y-4">
                {COLUMNS.map((column, index) => <div key={column.join()} className="flex flex-col gap-4">
                    {index === 0 && <SkillNotes />}
                    {column.map(group => <SkillTable key={group} group={group} skills={byGroup(group)} character={character}
                        definitions={definitions} careerKeys={careerKeys} onChange={changePurchase} />)}
                </div>)}
            </div>
        </div>
    );
}

/** The key to the rank boxes and the rank limits, read first, in the space the right column spends on headings. */
function SkillNotes() {
    return <section aria-label="Notes" className="panel flex-1 p-3 flex flex-col justify-center gap-2 text-xs hint">
        <p className="flex flex-wrap items-center gap-3" aria-hidden>
            <span className="flex items-center gap-1"><span className="rank-pip rank-pip-free" /> free rank</span>
            <span className="flex items-center gap-1"><span className="rank-pip rank-pip-bought" /> bought rank</span>
            <span className="flex items-center gap-1"><span className="cyber-box cyber-box-on" /> raised by cybernetics</span>
        </p>
        <p>During character creation no skill can be trained above rank 2, unless a species ability allows more (Corellian
            Humans can train Piloting to rank 3, for instance). After creation, the limit is rank 5, or 6 when a cybernetic
            implant adds the last rank.</p>
    </section>;
}

function SkillTable({ group, skills, character, definitions, careerKeys, onChange }: {
    group: SkillGroup; skills: Skill[]; character: Character; definitions: SkillDefinitions; careerKeys: ReadonlySet<string>;
    onChange: (key: string, delta: 1 | -1) => void;
}) {
    if (skills.length === 0) return null;
    return <div className="panel">
        <table className="data-table" aria-label={`${group} skills`}>
            <thead className="table-header"><tr>
                <th className="table-cell-small text-left">{group}</th>
                <th className="table-cell-small w-14 text-center" title="Career skills cost 5 XP less per rank">Career</th>
                <th className="table-cell-small w-44 text-center">Rank</th>
                <th className="table-cell-small w-14 text-center" title="Filled when a cybernetic implant raises this skill">Cyber</th>
                <th className="table-cell-small w-24 text-center">Next rank</th>
                <th className="table-cell-small w-40 text-left">Dice pool</th>
            </tr></thead>
            <tbody>{skills.map(skill => <SkillRow key={skill.key} skill={skill} character={character} definitions={definitions}
                isCareer={careerKeys.has(skill.key)} onChange={onChange} />)}</tbody>
        </table>
    </div>;
}

function SkillRow({ skill, character, definitions, isCareer, onChange }: {
    skill: Skill; character: Character; definitions: SkillDefinitions; isCareer: boolean; onChange: (key: string, delta: 1 | -1) => void;
}) {
    const increase = planSkillPurchaseChange(character, { key: skill.key, delta: 1 }, definitions);
    const decrease = planSkillPurchaseChange(character, { key: skill.key, delta: -1 }, definitions);
    const pool = getSkillDicePool(character, skill);
    const saved = character.skills.find(item => item.key === skill.key);
    const charKey = saved?.charKeyOverride ?? skill.charKey;
    return <tr className="skill-row">
        <th scope="row" className="table-cell-small text-left font-medium">
            <span className="inline-flex items-center gap-1.5">
                {skill.name} <span className="text-xs font-normal hint">({CHARACTERISTIC_SHORT[charKey] ?? charKey})</span>
                <InfoToggle topic={skill.name} wide>
                    <span className="font-semibold">{skill.name}</span>
                    {skill.description ? <FormattedDescription description={skill.description} /> : <span className="hint">No description.</span>}
                </InfoToggle>
            </span>
        </th>
        <td className="table-cell-small text-center">{isCareer && <Check aria-label="Career skill" className="w-4 h-4 inline text-success" />}</td>
        <td className="table-cell-small">
            <div className="flex items-center justify-center gap-1.5">
                <Button size="icon" variant="ghost" className="w-6 h-6" aria-label={'Undo ' + skill.name + ' purchase'}
                    title={decrease.ok ? 'Refund ' + -decrease.xpChange + ' XP' : decrease.message}
                    disabled={!decrease.ok} onClick={() => onChange(skill.key, -1)}><Minus className="w-4 h-4" /></Button>
                <RankPips skill={saved} />
                <span className="sr-only" aria-label={skill.name + ' total ranks'}>{getSkillTotalRanks(saved)}</span>
                <Button size="icon" variant="ghost" className="w-6 h-6" aria-label={'Increase ' + skill.name}
                    title={increase.ok ? 'Costs ' + increase.xpChange + ' XP' : increase.message}
                    disabled={!increase.ok} onClick={() => onChange(skill.key, 1)}><Plus className="w-4 h-4" /></Button>
            </div>
        </td>
        <td className="table-cell-small text-center"><CyberBox name={skill.name} ranks={saved?.rank.cyberRanks ?? 0} /></td>
        <td className="table-cell-small text-xs text-center">
            {increase.ok
                ? <span>{increase.xpChange} XP</span>
                : increase.code === 'insufficient-xp'
                    ? <span className="error-text" title={increase.message}>Not enough XP</span>
                    : <span className="hint" title={increase.message}>—</span>}
        </td>
        <td className="table-cell-small text-left">
            {pool.ok ? (
                <span className="inline-flex" role="img" aria-label={`${skill.name} dice pool: ${pool.proficiency} proficiency, ${pool.ability} ability`}>
                    {Array.from({ length: pool.proficiency }, (_, index) => <diceIcons.proficiencyIcon key={'p' + index} />)}
                    {Array.from({ length: pool.ability }, (_, index) => <diceIcons.abilityIcon key={'a' + index} />)}
                </span>
            ) : <span role="alert" className="error-text text-xs">{pool.message}</span>}
        </td>
    </tr>;
}

/** One box per trained rank, as on the printed character sheet, coloured by where the rank came from. */
function RankPips({ skill }: { skill: CharacterSkill | undefined }) {
    const trained = getSkillTrainingRank(skill);
    const free = (skill?.rank.speciesRanks ?? 0) + (skill?.rank.careerRanks ?? 0) + (skill?.rank.specializationRanks ?? 0);
    const bought = skill?.rank.purchasedRanks ?? 0;
    const pips = Array.from({ length: Math.max(5, trained) }, (_, index) =>
        index >= trained ? 'rank-pip' : index < free ? 'rank-pip rank-pip-free' : 'rank-pip rank-pip-bought');
    const parts = [free && `${free} free`, bought && `${bought} bought`].filter(Boolean).join(', ');
    return <span className="flex gap-0.5" title={`Trained rank ${trained}${parts ? `: ${parts}` : ''}`}>
        {pips.map((className, index) => <span key={index} className={className} />)}
    </span>;
}
