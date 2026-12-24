import type { Character, storedTalent } from '@/types/character';
import type { SkillDefinitions } from './skills';
import { resolveCareerSkillKeys } from './careerSkills';
import { canAfford, getExperienceSummary } from './experience';
import { getTalentRefund } from './talents';
import { getUpdatedForceRating } from './forceRating';
import { removeCareerSkillPicks, type SkillRefund } from './nonCareerPicks';
import { getOwnedSpecializationKeys, getPaidSpecializationKeys, getSpecializationPurchaseCost, getSpecializationSaleRefund, getSpecializationSurcharge, getStartingSpecializationKey } from './specializationSelections';

export type PaidSpecializationDefinitions = Pick<SkillDefinitions, 'careers' | 'specializations'> & Partial<Pick<SkillDefinitions, 'species' | 'skills'>>;
export interface PaidSpecializationChange {
    type: 'purchase' | 'sell';
    key: string;
}

export type PaidSpecializationResult =
    | {
        ok: true; character: Character; xpChange: number; talentRefund: number; removedTalents: readonly storedTalent[];
        /** Free non-career species picks in skills that become career skills, and the ranks bought on top of them. */
        speciesPicksRemoved: readonly string[]; skillsRefunded: readonly SkillRefund[]; requiresConfirmation: boolean;
    }
    | { ok: false; code: 'invalid-choice' | 'invalid-character' | 'missing-definition' | 'invalid-definition' | 'insufficient-xp' | 'stale-plan'; message: string };

const reject = (code: Extract<PaidSpecializationResult, { ok: false }>['code'], message: string): PaidSpecializationResult =>
    ({ ok: false, code, message });

export function planPaidSpecializationChange(
    character: Character, change: PaidSpecializationChange, definitions: PaidSpecializationDefinitions,
): PaidSpecializationResult {
    const { type, key } = change;
    const owned = getOwnedSpecializationKeys(character);
    const startingKey = getStartingSpecializationKey(character);
    const xp = getExperienceSummary(character);
    if (new Set(owned).size !== owned.length || ![xp.total, xp.spent].every(value => Number.isSafeInteger(value) && value >= 0)) {
        return reject('invalid-character', 'The saved specializations or XP are inconsistent.');
    }
    if ((type !== 'purchase' && type !== 'sell') || !key
        || (type === 'purchase' && (!startingKey || owned.includes(key)))
        || (type === 'sell' && !getPaidSpecializationKeys(character).includes(key))) {
        return reject('invalid-choice', 'Choose an unowned specialization to buy after choosing a starting tree, or an owned paid specialization to sell.');
    }
    const specialization = definitions.specializations.find(item => item.key === key);
    const career = definitions.careers.find(item => item.key === character.career);
    if (!specialization || !career) {
        return reject('missing-definition', 'The career or specialization definition is missing.');
    }

    const purchasing = type === 'purchase';
    const specializationXP = purchasing
        ? getSpecializationPurchaseCost(character, specialization, career)
        : -getSpecializationSaleRefund(character, specialization);
    if (purchasing && !canAfford(character, specializationXP)) {
        return reject('insufficient-xp', 'Not enough XP to purchase this specialization.');
    }

    const blocks = character.talents.filter(block => block.specializationKey === key);
    const removedTalents = purchasing ? [] : blocks.flatMap(block => block.talents);
    if ((purchasing && blocks.some(block => block.talents.length > 0)) || blocks.length > 1) {
        return reject('invalid-character', 'The saved talent purchases for this specialization are inconsistent.');
    }
    const refund = getTalentRefund(specialization, removedTalents);
    if (!refund.ok) return refund;
    const talentRefund = refund.xp;

    const spent = xp.spent + specializationXP - talentRefund;
    if (!Number.isSafeInteger(spent) || spent < 0) {
        return reject('invalid-character', 'The specialization change would leave an invalid spent XP balance.');
    }
    const keys = purchasing ? [...character.specializations, key] : character.specializations.filter(item => item !== key);
    const specializations = keys.some(Boolean) ? keys : [];
    const nonCareer = (character.nonCareerSpecializations ?? []).filter(item => item !== key);
    if (purchasing && getSpecializationSurcharge(specialization, career) > 0) nonCareer.push(key);
    const membership = resolveCareerSkillKeys({ ...character, specializations }, definitions);
    if (!membership.ok) return reject('missing-definition', membership.message);

    let next: Character = {
        ...character,
        specializations,
        skills: character.skills.map(skill => ({ ...skill, isCareer: membership.keys.has(skill.key) })),
        talents: purchasing ? character.talents : character.talents.filter(block => block.specializationKey !== key),
        experience: { ...character.experience, usedExperience: spent },
        xp: xp.total - spent,
    };
    if (nonCareer.length) next.nonCareerSpecializations = nonCareer;
    else delete next.nonCareerSpecializations;
    const forceRating = getUpdatedForceRating(character, next, definitions);
    if (forceRating === null) return reject('invalid-character', 'The Force rating of the character, career or specialization is invalid and needs correction.');
    next.forceRating = forceRating;
    const picks = removeCareerSkillPicks(next, membership.keys);
    if (!picks.ok) return reject('invalid-character', picks.message);
    next = picks.character;
    return {
        ok: true,
        xpChange: specializationXP - talentRefund + picks.xpChange,
        talentRefund,
        removedTalents,
        speciesPicksRemoved: picks.removed,
        skillsRefunded: picks.refunds,
        requiresConfirmation: removedTalents.length > 0 || picks.removed.length > 0,
        character: next,
    };
}
