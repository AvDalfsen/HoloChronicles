import type { Character, CharacterSkill } from '@/types/character';
import type { EquipmentRanks, EquipmentStats, ItemDefinition, OwnedItem } from '@/types/equipment';
import { CHARACTERISTIC_KEYS, getCharacteristicKey, recalculateTotalCharacteristic } from '@/domain/character/derivedStats';
import type { Species } from '@/types/species';
import { getItemDefinition, type EquipmentDefinitions } from './definitions';
import { getArmorStats, getItemEncumbrance, getItemMods, getWeaponStats, sumMods } from './itemStats';

// What a character's equipment adds up to. Only equipped items give bonuses, and only carried items weigh something.

export const NO_EQUIPMENT_STATS: EquipmentStats = { soak: 0, melee: 0, ranged: 0, strain: 0, force: 0 };
export const MAX_DEFENSE = 4;
/** Armor weighs this much less while it's worn. */
const WORN_ARMOR_DISCOUNT = 3;
export const isCybernetic = (definition: ItemDefinition) => definition.type === 'Cybernetics';

const withDefinitions = (items: readonly OwnedItem[], definitions: EquipmentDefinitions) => items.flatMap(item => {
    const definition = getItemDefinition(item, definitions);
    return definition ? [{ item, definition }] : [];
});
const best = (values: number[]) => Math.max(0, ...values);

/** Before the limit on defense, which depends on what else the character has. */
export function getEquipmentStats(items: readonly OwnedItem[], definitions: EquipmentDefinitions, forceRating = 0): EquipmentStats {
    const soak = { armor: [0], cybernetics: [0], gear: [0], weapon: [0] };
    const armorDefense = [0];
    const stats = { ...NO_EQUIPMENT_STATS };
    for (const { item, definition } of withDefinitions(items.filter(item => item.equipped), definitions)) {
        const mods = getItemMods(definition, item, definitions);
        let meleeBonus = sumMods(mods, 'MELEEDEFADD', 'DEFENSIVE');
        let rangedBonus = sumMods(mods, 'RANGEDEFADD', 'DEFLECTION');
        if (item.kind === 'armor') {
            const armor = getArmorStats(definition, item, definitions, forceRating);
            soak.armor.push(armor.soak);
            armorDefense.push(armor.melee - meleeBonus);
        } else {
            soak[item.kind === 'weapon' ? 'weapon' : isCybernetic(definition) ? 'cybernetics' : 'gear'].push(sumMods(mods, 'SOAKADD'));
            const either = sumMods(mods, 'DEFADD') + (forceRating > 0 ? sumMods(mods, 'DEFADDFORCE') : 0);
            meleeBonus += either;
            rangedBonus += either;
        }
        if (item.kind === 'weapon') {
            // Read from its qualities, because a mod can replace or remove one.
            const { qualities } = getWeaponStats(definition, item, definitions);
            meleeBonus += (qualities.get('DEFENSIVE') ?? 0) - sumMods(mods, 'DEFENSIVE');
            rangedBonus += (qualities.get('DEFLECTION') ?? 0) - sumMods(mods, 'DEFLECTION');
        }
        stats.melee += meleeBonus;
        stats.ranged += rangedBonus;
        stats.strain += sumMods(mods, 'STRAINADD');
        stats.force += sumMods(mods, 'FORCEADD');
    }
    // Two suits or two implants that raise soak don't add up, but one of each does.
    stats.soak = best(soak.armor) + best(soak.cybernetics) + best(soak.gear) + best(soak.weapon);
    stats.melee += best(armorDefense);
    stats.ranged += best(armorDefense);
    return stats;
}

/** The ranks in characteristics and skills that equipped items give. */
export function getEquipmentRanks(items: readonly OwnedItem[], definitions: EquipmentDefinitions): EquipmentRanks {
    const ranks: EquipmentRanks = { characteristics: {}, skills: {} };
    for (const { item, definition } of withDefinitions(items.filter(item => item.equipped), definitions)) {
        const source = isCybernetic(definition) ? 'cybernetics' : 'gear';
        for (const mod of getItemMods(definition, item, definitions)) {
            const count = mod.count || 1;
            const characteristic = getCharacteristicKey(mod.key);
            if (characteristic) (ranks.characteristics[characteristic] ??= { gear: 0, cybernetics: 0 })[source] += count;
            else if (mod.key && !mod.skillIsCareer && definitions.skills.has(mod.key)) (ranks.skills[mod.key] ??= { gear: 0, cybernetics: 0 })[source] += count;
        }
    }
    return ranks;
}

export interface Encumbrance {
    carried: number;
    threshold: number;
}

/** What one entry of the list adds to the total. */
export function getCarriedEncumbrance(item: OwnedItem, definition: ItemDefinition, definitions: EquipmentDefinitions): number {
    if (!item.carried) return 0;
    const each = getItemEncumbrance(definition, item, definitions);
    const worn = item.kind === 'armor' && item.equipped ? Math.min(each, WORN_ARMOR_DISCOUNT) : 0;
    return each * item.count - worn;
}

/** `definitions` can be null for a character without equipment. */
export function getEncumbrance(character: Character, definitions: EquipmentDefinitions | null, species?: Species): Encumbrance {
    const items = definitions ? withDefinitions(character.equipment, definitions) : [];
    const bonus = items.filter(({ item }) => item.equipped).reduce((sum, { item, definition }) => {
        const mods = getItemMods(definition, item, definitions!);
        return sum + sumMods(mods, 'ENCTADD', 'ENCTBRADD') + 3 * sumMods(mods, 'ENCTADD3') - sumMods(mods, 'ENCTSUB');
    }, 0);
    return {
        carried: items.reduce((sum, { item, definition }) => sum + getCarriedEncumbrance(item, definition, definitions!), 0),
        threshold: 5 + recalculateTotalCharacteristic(character, 'brawn') + (species?.startingAttrs.encumbranceBonus ?? 0) + bonus,
    };
}

/**
 * Replace a character's equipment, and change what depends on it. The app can't work out yet what talents add to an
 * imported character. So every value changes by the difference, which leaves those bonuses as they are.
 */
export function withEquipment(character: Character, equipment: OwnedItem[], definitions: EquipmentDefinitions): Character {
    const before = getEquipmentRanks(character.equipment, definitions);
    const after = getEquipmentRanks(equipment, definitions);
    const next = { ...character, equipment, characteristics: { ...character.characteristics } };
    for (const key of CHARACTERISTIC_KEYS) {
        const value = character.characteristics[key];
        const change = (source: 'gear' | 'cybernetics') =>
            Math.max(0, value[source] + (after.characteristics[key]?.[source] ?? 0) - (before.characteristics[key]?.[source] ?? 0));
        next.characteristics[key] = { ...value, gear: change('gear'), cybernetics: change('cybernetics') };
        next.characteristics[key].total = recalculateTotalCharacteristic(next, key);
    }
    next.skills = changeSkillRanks(character.skills, before, after);

    const old = character.equipmentStats ?? NO_EQUIPMENT_STATS;
    const stats = getEquipmentStats(equipment, definitions, character.forceRating - old.force);
    const otherDefense = { melee: character.defense.melee - old.melee, ranged: character.defense.ranged - old.ranged };
    // What's over the limit isn't kept, so that taking an item off later gives the right total again.
    stats.melee = Math.min(stats.melee, Math.max(0, MAX_DEFENSE - otherDefense.melee));
    stats.ranged = Math.min(stats.ranged, Math.max(0, MAX_DEFENSE - otherDefense.ranged));
    const brawn = recalculateTotalCharacteristic(next, 'brawn') - recalculateTotalCharacteristic(character, 'brawn');
    return {
        ...next,
        equipmentStats: stats,
        soak: Math.max(0, character.soak + brawn + stats.soak - old.soak),
        defense: { melee: otherDefense.melee + stats.melee, ranged: otherDefense.ranged + stats.ranged },
        strain: { ...character.strain, threshold: character.strain.threshold + stats.strain - old.strain },
        forceRating: Math.max(0, character.forceRating + stats.force - old.force),
    };
}

function changeSkillRanks(skills: CharacterSkill[], before: EquipmentRanks, after: EquipmentRanks): CharacterSkill[] {
    const next = [...skills];
    for (const key of new Set([...Object.keys(before.skills), ...Object.keys(after.skills)])) {
        const index = next.findIndex(skill => skill.key === key);
        const skill = index >= 0 ? next[index] : { key, rank: {} };
        const rank = { ...skill.rank };
        for (const [field, source] of [['gearRanks', 'gear'], ['cyberRanks', 'cybernetics']] as const) {
            const ranks = (rank[field] ?? 0) + (after.skills[key]?.[source] ?? 0) - (before.skills[key]?.[source] ?? 0);
            if (ranks > 0) rank[field] = ranks;
            else delete rank[field];
        }
        if (index >= 0) next[index] = { ...skill, rank };
        else next.push({ ...skill, rank });
    }
    return next;
}
