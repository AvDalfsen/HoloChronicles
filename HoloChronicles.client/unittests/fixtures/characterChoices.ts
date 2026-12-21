import { skillDefinitions } from './character';
import type { SkillDefinitions } from '@/domain/character/skills';
import { createDefaultCharacter } from '@/types/defaultCharacter';

export function choiceDefinitions(): SkillDefinitions {
    const base = structuredClone(skillDefinitions);
    const starting = { ...base.specializations[0], talentRows: [
        { cost: 5, talents: ['ROOT'], directions: [{ up: false, down: true, left: false, right: false }] },
        { cost: 12, talents: ['T'], directions: [{ up: true, down: false, left: false, right: false }] },
    ] };
    return { ...base,
        skills: [...base.skills, ...['COOL', 'VIGIL', 'PILOT'].map(key => ({ ...base.skills[0], key, name: key }))],
        careers: [
            { ...base.careers[0], careerSkills: ['ATHL', 'STEALTH', 'COOL', 'VIGIL'], freeRanks: 3 },
            base.careers[1],
            { ...base.careers[0], key: 'SHARED', name: 'Shared career', freeRanks: 0, attributes: { forceRating: 1 } },
        ],
        specializations: [starting,
            { ...starting, key: 'EXTRA', name: 'Additional specialization', universal: true, careerSkills: ['PILOT'] },
        ],
    };
}

export function choiceCharacter() {
    return { ...createDefaultCharacter(), career: 'CAREER', specializations: ['SPEC'] };
}
