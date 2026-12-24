import type { Character, CharacterSkill } from '@/types/character';
import type { Skill } from '@/types/skill';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import type { Species } from '@/types/species';
import { getCharacteristicKey, recalculateTotalCharacteristic } from './derivedStats';
import { canAfford, getExperienceSummary } from './experience';
import { capEffectiveRank } from './rankLimits';
import { resolveCareerSkillKeys } from './careerSkills';

export interface SkillDefinitions {
    skills: readonly Skill[];
    careers: readonly Career[];
    specializations: readonly Specialization[];
    /** Optional: species add career skills and free skill picks. */
    species?: readonly Species[];
}

/** Buy one paid rank (+1), or undo the highest purchased rank (-1). */
export interface SkillPurchaseChange {
    key: string;
    delta: 1 | -1;
}

type RejectionCode = 'invalid-character' | 'missing-definition' | 'rank-limit' | 'insufficient-xp' | 'no-purchase';

export type SkillPurchaseResult =
    | { ok: true; character: Character; xpChange: number }
    | { ok: false; code: RejectionCode; message: string };

const reject = (code: RejectionCode, message: string): SkillPurchaseResult => ({ ok: false, code, message });

/** Trained ranks that weren't bought. */
export function getSkillFreeRanks(skill: CharacterSkill | undefined): number {
    return (skill?.rank.speciesRanks ?? 0) + (skill?.rank.careerRanks ?? 0) + (skill?.rank.specializationRanks ?? 0)
        + (skill?.rank.talentRanks ?? 0) + (skill?.rank.grantedRanks ?? 0);
}

/** Training prices and the rank-five cap exclude bonuses from cybernetics and gear. */
export function getSkillTrainingRank(skill: CharacterSkill | undefined): number {
    return getSkillFreeRanks(skill) + (skill?.rank.purchasedRanks ?? 0);
}

export function getSkillTotalRanks(skill: CharacterSkill | undefined): number {
    const cybernetics = skill?.rank.cyberRanks ?? 0;
    return capEffectiveRank('skill', getSkillTrainingRank(skill) + (skill?.rank.gearRanks ?? 0) + cybernetics, cybernetics);
}

/** Numeric pool only; SVGs and presentation stay in the screen. */
export function getSkillDicePool(character: Character, definition: Skill) {
    const skill = character.skills.find(item => item.key === definition.key);
    const key = getCharacteristicKey(skill?.charKeyOverride ?? definition.charKey);
    if (!key) return { ok: false as const, message: `Unknown characteristic for ${definition.name}.` };

    const rank = getSkillTotalRanks(skill);
    const characteristic = recalculateTotalCharacteristic(character, key);
    if (![rank, characteristic].every(value => Number.isSafeInteger(value) && value >= 0)) {
        return { ok: false as const, message: `Invalid ranks or characteristic for ${definition.name}.` };
    }
    const proficiency = Math.min(rank, characteristic);
    return { ok: true as const, rank, proficiency, ability: Math.max(rank, characteristic) - proficiency };
}

/** Purchased ranks that carry the +5 non-career surcharge (OggDude's NonCareerRanks). */
export function getNonCareerRanks(skill: CharacterSkill | undefined): number {
    return skill?.rank.nonCareerRanks ?? 0;
}

/** XP that the purchased ranks are worth, recalculated from the ranks themselves (as OggDude does).
 * Purchased ranks sit on top of the free ranks: rank r costs 5 x r, plus 5 for each non-career rank. */
export function getSkillPurchaseValue(skill: CharacterSkill | undefined): number {
    const purchased = skill?.rank.purchasedRanks ?? 0;
    const top = getSkillTrainingRank(skill);
    let xp = 0;
    for (let rank = top - purchased + 1; rank <= top; rank++) xp += rank * 5;
    return xp + getNonCareerRanks(skill) * 5;
}

/** Whether undoing the highest purchased rank also returns a non-career surcharge.
 * OggDude records only a count, so assume surcharged ranks were bought while the skill was non-career:
 * the newest rank is surcharged when the skill is non-career now, or when every purchased rank is. */
function highestRankIsNonCareer(skill: CharacterSkill, isCareer: boolean): boolean {
    const nonCareer = getNonCareerRanks(skill);
    return nonCareer > 0 && (!isCareer || nonCareer >= (skill.rank.purchasedRanks ?? 0));
}

function validSkill(skill: CharacterSkill): boolean {
    const ranks = skill.rank;
    return !!ranks && [ranks.speciesRanks ?? 0, ranks.careerRanks ?? 0, ranks.specializationRanks ?? 0,
        ranks.purchasedRanks ?? 0, ranks.cyberRanks ?? 0, ranks.nonCareerRanks ?? 0,
        ranks.talentRanks ?? 0, ranks.grantedRanks ?? 0, ranks.gearRanks ?? 0]
        .every(value => Number.isSafeInteger(value) && value >= 0)
        && getNonCareerRanks(skill) <= (ranks.purchasedRanks ?? 0);
}

function validExperience(character: Character): boolean {
    const { total, spent } = getExperienceSummary(character);
    return [total, spent].every(value => Number.isSafeInteger(value) && value >= 0);
}

/** Store the purchased ranks and the OggDude-shaped non-career count. */
function withRanks(skill: CharacterSkill, purchasedRanks: number, nonCareerRanks: number): CharacterSkill {
    const rank = { ...skill.rank, purchasedRanks };
    if (nonCareerRanks > 0) rank.nonCareerRanks = nonCareerRanks;
    else delete rank.nonCareerRanks;
    return { ...skill, rank };
}

function withSpending(character: Character, skills: CharacterSkill[], xpChange: number): Character | null {
    const usedExperience = character.experience.usedExperience + xpChange;
    if (!Number.isSafeInteger(usedExperience) || usedExperience < 0) return null;
    const updated = { ...character, skills, experience: { ...character.experience, usedExperience } };
    return { ...updated, xp: getExperienceSummary(updated).available };
}

/** Buy or undo one paid rank, without mutating the character or definitions. */
export function planSkillPurchaseChange(character: Character, change: SkillPurchaseChange, definitions: SkillDefinitions): SkillPurchaseResult {
    if (!definitions.skills.some(skill => skill.key === change.key)) {
        return reject('missing-definition', 'This skill definition is missing. Restore it before editing its ranks.');
    }
    const matches = character.skills.filter(skill => skill.key === change.key);
    const skill = matches[0] ?? { key: change.key, rank: {} };
    if ((change.delta !== 1 && change.delta !== -1) || matches.length > 1
        || !validSkill(skill) || !validExperience(character)) {
        return reject('invalid-character', 'This character has inconsistent skill ranks or XP and needs correction before editing.');
    }
    const purchasedRanks = skill.rank.purchasedRanks ?? 0;
    const nonCareerRanks = getNonCareerRanks(skill);
    const trainingRank = getSkillTrainingRank(skill);
    const status = resolveCareerSkillKeys(character, definitions);

    let xpChange: number;
    let updatedSkill: CharacterSkill;
    if (change.delta === 1) {
        if (!status.ok) return reject('missing-definition', status.message);
        const isCareer = status.keys.has(change.key);
        if (trainingRank >= 5) return reject('rank-limit', 'Skill purchases cannot raise the trained rank above 5.');
        xpChange = (trainingRank + 1) * 5 + (isCareer ? 0 : 5);
        if (!canAfford(character, xpChange)) {
            return reject('insufficient-xp', `This increase costs ${xpChange} XP; ${getExperienceSummary(character).available} XP is available.`);
        }
        updatedSkill = { ...withRanks(skill, purchasedRanks + 1, nonCareerRanks + (isCareer ? 0 : 1)), isCareer };
    } else {
        if (purchasedRanks === 0) return reject('no-purchase', 'There is no purchased skill rank to undo.');
        // Undo still works without career definitions; fall back to the saved career flag.
        const isCareer = status.ok ? status.keys.has(change.key) : !!skill.isCareer;
        const surcharged = highestRankIsNonCareer(skill, isCareer);
        xpChange = -(trainingRank * 5 + (surcharged ? 5 : 0));
        updatedSkill = withRanks(skill, purchasedRanks - 1, nonCareerRanks - (surcharged ? 1 : 0));
    }

    const skills = matches.length
        ? character.skills.map(item => item.key === change.key ? updatedSkill : item)
        : [...character.skills, updatedSkill];
    const next = withSpending(character, skills, xpChange);
    if (!next) return reject('invalid-character', 'This refund exceeds the spent XP; correct the character before editing.');
    return { ok: true, character: next, xpChange };
}

/** Remove paid ranks for the selected skills (all skills when omitted) and refund their recalculated value together. */
export function planSkillPurchaseReset(character: Character, skillKeys?: readonly string[]): SkillPurchaseResult {
    if (!validExperience(character) || new Set(character.skills.map(skill => skill.key)).size !== character.skills.length
        || !character.skills.every(validSkill)) {
        return reject('invalid-character', 'This character has inconsistent skill ranks or XP and needs correction before resetting purchases.');
    }
    const selectedKeys = new Set(skillKeys ?? character.skills.map(skill => skill.key));
    let refund = 0;
    const skills = character.skills.map(skill => {
        if (!selectedKeys.has(skill.key) || !(skill.rank.purchasedRanks ?? 0)) return skill;
        refund += getSkillPurchaseValue(skill);
        return withRanks(skill, 0, 0);
    });
    const xpChange = 0 - refund;
    const next = withSpending(character, skills, xpChange);
    if (!next) return reject('invalid-character', 'The skill purchases are worth more than the spent XP; correct the character before resetting them.');
    return { ok: true, character: next, xpChange };
}
