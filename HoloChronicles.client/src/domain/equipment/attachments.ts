import type { AttachmentDefinition, ItemDefinition, ItemKind } from '@/types/equipment';
import type { EquipmentDefinitions } from './definitions';
import { getCrystalLimit, getHardPoints, getItemMods, getWeaponStats, sumMods, type ItemParts } from './itemStats';

const TYPE_OF: Record<ItemKind, string> = { weapon: 'Weapon', armor: 'Armor', gear: 'Gear' };
/** What a mod costs, unless the attachment says otherwise. */
const MOD_PRICE = 100;

export const getAttachmentPrice = (attachment: AttachmentDefinition, item: ItemDefinition) => (attachment.price ?? 0) * (item.attachCostMult || 1);
export const getModPrice = (attachment: AttachmentDefinition) => attachment.useModPrice ? attachment.modPrice ?? 0 : MOD_PRICE;

/** Whether this kind of attachment is made for the item, whatever is on it already. */
export function suitsItem(attachment: AttachmentDefinition, kind: ItemKind, item: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): boolean {
    // Hidden attachments only come built into an item. Jury rigging needs the talent of that name.
    if (attachment.type !== TYPE_OF[kind] || attachment.hidden || attachment.juryRigged) return false;
    const mods = getItemMods(item, parts, definitions);
    const categories = [...item.categories ?? [], ...(sumMods(mods, 'SEAL') ? ['Sealable'] : []), ...(sumMods(mods, 'SEALED') ? ['Sealed'] : [])];
    // Some crystals don't say what they're for.
    if (attachment.isCrystal && !categories.includes('Lightsaber')) return false;
    const { itemLimit = [], skillLimit = [], typeLimit = [], categoryLimit = [] } = attachment;
    const isLimited = [itemLimit, skillLimit, typeLimit, categoryLimit].some(limit => limit.length > 0);
    // Any one of these is enough.
    const isMeant = itemLimit.includes(item.key) || skillLimit.includes(item.skillKey ?? '') || typeLimit.includes(item.type ?? '')
        || categoryLimit.some(category => categories.includes(category));
    if (isLimited && !isMeant) return false;

    const { encumbrance = 0, soak = 0, defense = 0 } = item;
    const { minEnc, maxEnc, minSoak, maxSoak, minDefense = 0, maxDefense = 0 } = attachment;
    if ((minEnc && encumbrance < minEnc) || (maxEnc && encumbrance > maxEnc)) return false;
    if ((minSoak && soak < minSoak) || (maxSoak && soak > maxSoak)) return false;
    if (((minDefense || attachment.forceMinDefense) && defense < minDefense) || ((maxDefense || attachment.forceMaxDefense) && defense > maxDefense)) return false;
    if (attachment.excludedMods?.length) {
        const { qualities } = getWeaponStats(item, parts, definitions);
        if (attachment.excludedMods.some(key => qualities.has(key))) return false;
    }
    return true;
}

/** Whether a crystal can go into the item, apart from its hard points. */
export function hasRoomForCrystal(kind: ItemKind, item: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): boolean {
    const isCrystal = (key: string) => !!definitions.attachments.get(key)?.isCrystal;
    return parts.attachments.filter(({ key }) => isCrystal(key)).length < getCrystalLimit(item, parts, definitions)
        && [...definitions.attachments.values()].some(attachment => attachment.isCrystal && suitsItem(attachment, kind, item, parts, definitions));
}

/** Why the attachment can't be added now, or null when it can. */
export function getAttachmentProblem(attachment: AttachmentDefinition, kind: ItemKind, item: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): string | null {
    if (!suitsItem(attachment, kind, item, parts, definitions)) return 'This attachment doesn\'t suit the item.';
    if (attachment.isCrystal && !hasRoomForCrystal(kind, item, parts, definitions)) return 'There\'s no room for another crystal.';
    // The attachment can bring hard points of its own, or take some away.
    const { total, used } = getHardPoints(item, { ...parts, attachments: [...parts.attachments, { key: attachment.key, mods: [] }] }, definitions);
    if (used > total) {
        const now = getHardPoints(item, parts, definitions);
        const left = Math.max(0, now.total - now.used);
        return `It needs ${attachment.hp ?? 0} hard ${attachment.hp === 1 ? 'point' : 'points'}, and ${left} ${left === 1 ? 'is' : 'are'} left.`;
    }
    return null;
}
