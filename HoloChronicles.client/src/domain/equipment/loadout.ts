import type { Character } from '@/types/character';
import type { ItemDefinition, OwnedItem } from '@/types/equipment';
import type { Species } from '@/types/species';
import { getItemDefinition, type EquipmentDefinitions } from './definitions';
import { getItemMods, modText, sumMods } from './itemStats';
import { isCybernetic } from './totals';

// What a character has in use. The game has no item slots: there's one suit of armor, implants have a limit, and the
// rest is up to the player and the GM. How many weapons are ready isn't limited, because of species with four arms and
// weapons that are mounted on armor, strapped to a wrist or built into a boot.

/** How many implants a droid can have, whatever its Brawn. */
const DROID_IMPLANTS = 6;
const DROID_SPECIES = 'DROID';

export interface InventoryGroup {
    key: 'weapons' | 'armor' | 'implants' | 'gear' | 'stowed' | 'left';
    items: OwnedItem[];
}

const GROUPS: InventoryGroup['key'][] = ['weapons', 'armor', 'implants', 'gear', 'stowed', 'left'];
const KINDS = ['weapon', 'armor', 'gear'];

function groupOf(item: OwnedItem, definition: ItemDefinition | undefined): InventoryGroup['key'] {
    if (!item.carried) return 'left';
    if (!item.equipped) return 'stowed';
    if (item.kind === 'weapon') return 'weapons';
    if (item.kind === 'armor') return 'armor';
    return definition && isCybernetic(definition) ? 'implants' : 'gear';
}

/** Everything the character has by how it's used, without the empty groups. */
export function groupInventory(items: readonly OwnedItem[], definitions: EquipmentDefinitions): InventoryGroup[] {
    const groups = new Map(GROUPS.map(key => [key, [] as OwnedItem[]]));
    for (const item of items) groups.get(groupOf(item, getItemDefinition(item, definitions)))!.push(item);
    for (const group of groups.values()) group.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
    return [...groups].map(([key, items]) => ({ key, items })).filter(group => group.items.length > 0);
}

/** How many implants are in use, and how many the character can have. Talents that raise the limit don't count yet. */
export function getImplants(character: Character, definitions: EquipmentDefinitions, species?: Species): { used: number; limit: number } {
    const base = species?.key === DROID_SPECIES ? DROID_IMPLANTS : character.characteristics.brawn.total + (species?.cyberneticsAdjust ?? 0);
    let used = 0, limit = base;
    for (const item of character.equipment.filter(item => item.equipped)) {
        const definition = getItemDefinition(item, definitions);
        if (!definition) continue;
        const mods = getItemMods(definition, item, definitions);
        limit += sumMods(mods, 'CYBERADD') - sumMods(mods, 'CYBERSUB');
        if (item.kind === 'gear' && isCybernetic(definition) && !sumMods(mods, 'CYBERNONE')) used += item.count;
    }
    return { used, limit: Math.max(0, limit) };
}

/** What the worn armor can hold a weapon with, such as a shoulder mount or holsters. */
export function getWeaponMounts(character: Character, definitions: EquipmentDefinitions): string[] {
    return character.equipment.filter(item => item.kind === 'armor' && item.equipped).flatMap(item => {
        const definition = getItemDefinition(item, definitions);
        return definition ? getItemMods(definition, item, definitions).filter(mod => /^(MOUNT|HOLSTER)/.test(mod.key ?? '')).map(mod => modText(mod, definitions)) : [];
    });
}
