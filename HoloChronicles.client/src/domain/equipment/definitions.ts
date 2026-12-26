import type { Skill } from '@/types/skill';
import type { Talent } from '@/types/talent';
import type { AttachmentDefinition, CraftImprovement, CraftTemplate, ItemDefinition, ItemDescriptor, ItemKind, OwnedItem } from '@/types/equipment';
import { buildCraftedItem } from './crafting';

/** The game data that equipment needs, by key. */
export interface EquipmentDefinitions {
    items: Record<ItemKind, ReadonlyMap<string, ItemDefinition>>;
    attachments: ReadonlyMap<string, AttachmentDefinition>;
    descriptors: ReadonlyMap<string, ItemDescriptor>;
    templates: ReadonlyMap<string, CraftTemplate>;
    improvements: ReadonlyMap<string, CraftImprovement>;
    skills: ReadonlyMap<string, Skill>;
    talents: ReadonlyMap<string, Talent>;
}

export interface EquipmentLists {
    weapons: readonly ItemDefinition[];
    armor: readonly ItemDefinition[];
    gear: readonly ItemDefinition[];
    attachments: readonly AttachmentDefinition[];
    descriptors: readonly ItemDescriptor[];
    templates: readonly CraftTemplate[];
    improvements: readonly CraftImprovement[];
    skills: readonly Skill[];
    talents: readonly Talent[];
}

const byKey = <T extends { key: string }>(items: readonly T[]) => new Map(items.map(item => [item.key, item]));
/** The kinds of attachments for what a person carries. The others are for vehicles and mounts. */
const ATTACHMENT_TYPES = ['Weapon', 'Armor', 'Gear'];
export const CRYSTAL_TYPE = 'Lightsaber crystal';

/** The game data only knows crystals as attachments. As gear, a character can also have one that isn't in a lightsaber yet. */
const asGear = ({ key, name, description, sources, price, rarity, restricted, encumbrance }: AttachmentDefinition): ItemDefinition =>
    ({ key, name, description, sources, price, rarity, restricted, encumbrance, type: CRYSTAL_TYPE });

export function createEquipmentDefinitions(lists: EquipmentLists): EquipmentDefinitions {
    return {
        items: {
            weapon: byKey(lists.weapons.filter(weapon => weapon.type !== 'Vehicle')),
            armor: byKey(lists.armor),
            gear: byKey([...lists.gear, ...lists.attachments.filter(attachment => attachment.isCrystal).map(asGear)]),
        },
        attachments: byKey(lists.attachments.filter(attachment => ATTACHMENT_TYPES.includes(attachment.type))),
        descriptors: byKey(lists.descriptors),
        templates: byKey(lists.templates),
        improvements: byKey(lists.improvements),
        skills: byKey(lists.skills),
        talents: byKey(lists.talents),
    };
}

/** What an owned item is. Undefined when the game data doesn't have it (any more). */
export function getItemDefinition(item: OwnedItem, definitions: EquipmentDefinitions): ItemDefinition | undefined {
    if (item.crafted) return buildCraftedItem(item.crafted, definitions)?.definition;
    return item.custom ?? definitions.items[item.kind].get(item.key);
}

/** Whether it's a crystal that isn't in a lightsaber. */
export const isLooseCrystal = (item: Pick<OwnedItem, 'kind' | 'key'>, definitions: EquipmentDefinitions) =>
    item.kind === 'gear' && !!definitions.attachments.get(item.key)?.isCrystal;

export function getItemName(item: OwnedItem, definitions: EquipmentDefinitions): string {
    return item.name || getItemDefinition(item, definitions)?.name || item.key || 'Unknown item';
}
