import type { Character } from '@/types/character';
import { planSkillPurchaseReset } from './skills';
import { getSpeciesChoices } from './species';

export interface SkillRefund {
    skillKey: string;
    ranks: number;
    xp: number;
}

/**
 * Remove the species' free non-career picks (a Human's two) in skills that are career skills now, with the free rank
 * each one gave. Ranks bought on top of that free rank are refunded, because their price depends on it.
 */
export function removeCareerSkillPicks(character: Character, careerSkillKeys: ReadonlySet<string>) {
    const choices = getSpeciesChoices(character);
    const removed = choices.nonCareerSkills.filter(key => careerSkillKeys.has(key));
    const refunds: SkillRefund[] = [];
    if (removed.length === 0) return { ok: true as const, character, removed, refunds, xpChange: 0 };

    let next = character;
    let xpChange = 0;
    for (const key of removed) {
        const reset = planSkillPurchaseReset(next, [key]);
        if (!reset.ok) return { ok: false as const, message: reset.message };
        const ranks = next.skills.find(skill => skill.key === key)?.rank.purchasedRanks ?? 0;
        if (ranks > 0) refunds.push({ skillKey: key, ranks, xp: -reset.xpChange });
        next = reset.character;
        xpChange += reset.xpChange;
    }
    const skills = next.skills.map(skill => {
        if (!removed.includes(skill.key)) return skill;
        const rank = { ...skill.rank };
        const speciesRanks = (rank.speciesRanks ?? 0) - 1;
        if (speciesRanks > 0) rank.speciesRanks = speciesRanks;
        else delete rank.speciesRanks;
        return { ...skill, rank };
    });
    return {
        ok: true as const, removed, refunds, xpChange,
        character: {
            ...next, skills,
            speciesChoices: { ...choices, nonCareerSkills: choices.nonCareerSkills.filter(key => !careerSkillKeys.has(key)) },
        },
    };
}
