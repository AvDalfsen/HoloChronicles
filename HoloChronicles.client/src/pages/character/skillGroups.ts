import type { Skill } from '@/types/skill';

export const SKILL_GROUPS = ['General', 'Social', 'Combat', 'Knowledge'] as const;
export type SkillGroup = typeof SKILL_GROUPS[number];

/**
 * The rulebooks list only General, Combat and Knowledge skills. HoloChronicles also puts the five skills used to sway
 * others under Social, as character sheets such as Foundry's do, so General is not twice as long as the rest.
 */
const SOCIAL_SKILLS = new Set(['CHARM', 'COERC', 'DECEP', 'LEAD', 'NEG']);

export function skillGroup(skill: Skill): SkillGroup {
    if (SOCIAL_SKILLS.has(skill.key)) return 'Social';
    const type = (skill.typeValue ?? '').toLowerCase();
    if (type.includes('combat')) return 'Combat';
    if (type.includes('knowledge')) return 'Knowledge';
    return 'General';
}

export const CHARACTERISTIC_SHORT: Record<string, string> = { BR: 'Br', AG: 'Ag', INT: 'Int', CUN: 'Cun', WIL: 'Wil', PR: 'Pr' };
