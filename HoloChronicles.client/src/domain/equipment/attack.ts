import type { Character } from '@/types/character';
import type { ItemMod } from '@/types/equipment';
import { getSkillDicePool } from '@/domain/character/skills';
import { createPool, type DicePool } from '@/domain/dice/dice';
import type { EquipmentDefinitions } from './definitions';
import { sumMods, type WeaponStats } from './itemStats';

export interface AttackPool {
    /** Without the difficulty, which depends on the range. */
    pool: DicePool;
    /** Points of Brawn or Agility that the character is short for this weapon. Each one makes attacks harder. */
    short: number;
    shortOf: string[];
}

/** The dice of an attack with a weapon, with what its qualities and mods change. Null when it can't attack. */
export function getAttackPool(weapon: WeaponStats, mods: readonly ItemMod[], definitions: EquipmentDefinitions, character: Character): AttackPool | null {
    const skill = definitions.skills.get(weapon.skillKey);
    const dice = skill && getSkillDicePool(character, skill);
    if (!dice?.ok || (weapon.damage === null && weapon.crit === null)) return null;
    const quality = (key: string) => weapon.qualities.get(key) ?? 0;
    const { brawn, agility } = character.characteristics;
    return {
        pool: createPool({
            proficiency: dice.proficiency, ability: dice.ability, boost: quality('ACCURATE') + sumMods(mods, 'BOOSTADD'),
            setback: Math.max(0, quality('INACCURATE') + sumMods(mods, 'SETBACKADD') - sumMods(mods, 'SETBACKSUB')),
        }),
        short: Math.max(0, quality('CUMBERSOME') - brawn.total) + Math.max(0, quality('UNWIELDY') - agility.total),
        shortOf: [...(quality('CUMBERSOME') > brawn.total ? ['Brawn'] : []), ...(quality('UNWIELDY') > agility.total ? ['Agility'] : [])],
    };
}
