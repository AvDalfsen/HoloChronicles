import type { AttachmentDefinition, ItemDefinition, ItemMod, OwnedItem, WeaponModifier } from '@/types/equipment';
import type { EquipmentDefinitions } from './definitions';

// What an item does with its attachments and mods. Mods add up, whatever they came with.

/** An item in the shop has no attachments yet. */
export type ItemParts = Pick<OwnedItem, 'attachments' | 'extraHardPoints'>;
export const NO_PARTS: ItemParts = { attachments: [] };

export const RANGES = ['wrEngaged', 'wrShort', 'wrMedium', 'wrLong', 'wrExtreme'] as const;
const RANGE_NAMES: Record<string, string> = { wrEngaged: 'Engaged', wrShort: 'Short', wrMedium: 'Medium', wrLong: 'Long', wrExtreme: 'Extreme' };
export const rangeName = (range: string | undefined) => RANGE_NAMES[range ?? ''] ?? '—';
/** Weapons that always use Brawn. Others, such as a throwing knife, do when they add damage to it. */
const BRAWN_SKILLS = ['BRAWL', 'MELEE'];

export const modCount = (mod: ItemMod) => mod.count || 1;
/** The total count of the mods with one of these keys. */
export function sumMods(mods: readonly ItemMod[], ...keys: string[]): number {
    return mods.reduce((sum, mod) => sum + (mod.key && keys.includes(mod.key) ? modCount(mod) : 0), 0);
}
const lastMod = (mods: readonly ItemMod[], key: string) => mods.filter(mod => mod.key === key).at(-1)?.count;

/** The attachments that count, with their definitions. Of several crystals in a lightsaber, only the last one does. */
export function getWorkingAttachments(parts: ItemParts, definitions: EquipmentDefinitions) {
    const attachments = parts.attachments.flatMap(owned => {
        const definition = definitions.attachments.get(owned.key);
        return definition ? [{ owned, definition }] : [];
    });
    const crystal = attachments.filter(({ definition }) => definition.isCrystal).at(-1);
    return attachments.filter(attachment => !attachment.definition.isCrystal || attachment === crystal);
}

/** The mods that come with an attachment, and the ones that were installed. */
function attachmentMods({ owned, definition }: { owned: OwnedItem['attachments'][number]; definition: AttachmentDefinition }): ItemMod[] {
    const installed = owned.mods.flatMap(({ index, installed: count }) => {
        const mod = definition.addedMods?.[index];
        return mod && count > 0 ? [{ ...mod, count }] : [];
    });
    return [...definition.baseMods ?? [], ...installed];
}

/** Every mod of the item itself, so without those of a weapon inside it. */
export function getItemMods(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): ItemMod[] {
    return [...definition.baseMods ?? [], ...getWorkingAttachments(parts, definitions).flatMap(attachmentMods)]
        .filter(mod => mod.weaponModifierIndex === undefined);
}

/** The qualities with their counts, in the order in which the item gets them. */
function getQualities(own: readonly ItemMod[], mods: readonly ItemMod[], definitions: EquipmentDefinitions): Map<string, number> {
    const qualities = new Map<string, number>();
    const isQuality = (mod: ItemMod) => !!mod.key && !!definitions.descriptors.get(mod.key)?.isQuality;
    const change = (mod: ItemMod) => {
        const before = qualities.get(mod.key!) ?? 0;
        const count = modCount(mod);
        qualities.set(mod.key!, mod.qualReplace ? count : mod.qualSet ? Math.max(before, count) : before + count);
    };
    const added = mods.filter(isQuality);
    // A mod that replaces a quality does so before others add to it.
    for (const mod of [...own, ...added.filter(mod => mod.qualReplace), ...added.filter(mod => !mod.qualReplace)]) if (mod.key) change(mod);
    for (const mod of mods) {
        const [, action, key] = /^(REMQUAL|SUBQUAL)(.+)$/.exec(mod.key ?? '') ?? [];
        if (!key) continue;
        const left = action === 'REMQUAL' ? 0 : (qualities.get(key) ?? 0) - modCount(mod);
        if (left > 0) qualities.set(key, left);
        else qualities.delete(key);
    }
    return qualities;
}

export interface WeaponStats {
    name: string;
    skillKey: string;
    /** Null when it does no damage of its own, such as a launcher or a hilt without a crystal. */
    damage: number | null;
    /** The wielder's Brawn is added to the damage. */
    addsBrawn: boolean;
    /** Null when it can't critically hit. */
    crit: number | null;
    range: string | undefined;
    twoHanded: boolean;
    qualities: Map<string, number>;
}

function readWeapon(name: string, weapon: WeaponModifier, mods: readonly ItemMod[], hasCrystal: boolean, definitions: EquipmentDefinitions): WeaponStats {
    const qualities = getQualities(weapon.qualities ?? [], mods, definitions);
    const skillKey = sumMods(mods, 'USERANGLT') ? 'RANGLT' : weapon.skillKey ?? '';
    const ownDamage = lastMod(mods, 'DAMSET') ?? weapon.damage ?? 0;
    const addsBrawn = ownDamage === 0 && !weapon.noMelee && (BRAWN_SKILLS.includes(skillKey) || !!weapon.damageAdd);
    const extra = sumMods(mods, 'DAMADD') - sumMods(mods, 'DAMSUB') + (hasCrystal ? sumMods(mods, 'DAMADDCRYS') - sumMods(mods, 'DAMSUBCRYS') : 0)
        + (qualities.has('SUPERIOR') ? 1 : 0) - (qualities.has('INFERIOR') ? 1 : 0);
    const crit = lastMod(mods, 'CRITSET') ?? weapon.crit ?? 0;
    let range = RANGES.indexOf(weapon.rangeValue as typeof RANGES[number]);
    if (range >= 0) {
        range = Math.min(RANGES.length - 1, Math.max(0, range + sumMods(mods, 'RANGEADD') - sumMods(mods, 'RANGESUB')));
        if (sumMods(mods, 'RANGEREDMED')) range = Math.min(range, RANGES.indexOf('wrMedium'));
    }
    return {
        name, skillKey, addsBrawn, qualities,
        damage: ownDamage || addsBrawn ? Math.max(0, (ownDamage || (weapon.damageAdd ?? 0)) + extra) : null,
        crit: crit > 0 ? Math.max(1, crit - sumMods(mods, 'CRITSUB')) : null,
        range: range >= 0 ? RANGES[range] : undefined,
        twoHanded: weapon.hands === 'whTwoHanded',
    };
}

export function getWeaponStats(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): WeaponStats {
    const hasCrystal = getWorkingAttachments(parts, definitions).some(attachment => attachment.definition.isCrystal);
    return readWeapon(definition.name, definition, getItemMods(definition, parts, definitions), hasCrystal, definitions);
}

/** The extra weapons inside an item and its attachments, such as a blade in a boot. */
export function getExtraWeapons(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): WeaponStats[] {
    const read = (weapons: WeaponModifier[] | undefined, mods: readonly ItemMod[], fallback: string) => (weapons ?? []).flatMap((weapon, index) =>
        weapon.skillKey ? [readWeapon(weapon.unarmedName || fallback, weapon,
            [...weapon.baseMods ?? [], ...mods.filter(mod => mod.weaponModifierIndex === index)], false, definitions)] : []);
    return [
        ...read(definition.weaponModifiers, definition.baseMods ?? [], definition.name),
        ...getWorkingAttachments(parts, definitions).flatMap(attachment =>
            read(attachment.definition.weaponModifiers, attachmentMods(attachment), attachment.definition.name)),
    ];
}

/** `brawn` is the wielder's. Without it, the damage of a melee weapon shows as what it adds. */
export function damageText({ damage, addsBrawn }: Pick<WeaponStats, 'damage' | 'addsBrawn'>, brawn?: number): string {
    if (damage === null) return '—';
    if (!addsBrawn) return String(damage);
    return brawn === undefined ? `Br+${damage}` : String(brawn + damage);
}

export interface ArmorStats {
    soak: number;
    melee: number;
    ranged: number;
}

/** Only the armor's own defense: other bonuses, such as those of a Defensive weapon, add up for the whole character. */
export function getArmorStats(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions, forceRating = 0): ArmorStats {
    const mods = getItemMods(definition, parts, definitions);
    const superior = sumMods(mods, 'SUPERIOR') > 0;
    const inferior = sumMods(mods, 'INFERIOR') > 0;
    let defense = (lastMod(mods, 'DEFSET') ?? definition.defense ?? 0) + sumMods(mods, 'DEFADD') + (forceRating > 0 ? sumMods(mods, 'DEFADDFORCE') : 0);
    let soak = (lastMod(mods, 'SOAKSET') ?? definition.soak ?? 0) + sumMods(mods, 'SOAKADD');
    if (superior && !inferior) soak++;
    // Inferior armor protects less: a point of defense, or of soak when it has no defense.
    if (inferior && !superior) {
        if (defense > 0) defense--;
        else soak--;
    }
    return {
        soak: Math.max(0, soak),
        melee: defense + sumMods(mods, 'MELEEDEFADD', 'DEFENSIVE'),
        ranged: defense + sumMods(mods, 'RANGEDEFADD', 'DEFLECTION'),
    };
}

export interface HardPoints {
    total: number;
    used: number;
}

/** A lightsaber holds one crystal. A mod can make room for more, which take no hard points. */
export function getCrystalLimit(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): number {
    return 1 + sumMods(getItemMods(definition, parts, definitions), 'ADDCRYSTNC');
}

export function getHardPoints(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): HardPoints {
    const mods = getItemMods(definition, parts, definitions);
    const cost = (crystal: boolean) => parts.attachments.flatMap(({ key, builtIn }) => {
        const attachment = definitions.attachments.get(key);
        return attachment && !builtIn && !!attachment.isCrystal === crystal ? [attachment.hp ?? 0] : [];
    });
    return {
        total: Math.max(0, (definition.hp ?? 0) + (parts.extraHardPoints ?? 0) + sumMods(mods, 'HPADD') - sumMods(mods, 'HPSUB')),
        used: cost(false).reduce((sum, hp) => sum + hp, 0) + Math.max(0, ...cost(true)),
    };
}

/** Of one item. Mods can't make something weigh nothing. */
export function getItemEncumbrance(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): number {
    const mods = getItemMods(definition, parts, definitions);
    const start = (definition.encumbrance ?? 0)
        + (definition.weaponModifiers ?? []).reduce((sum, weapon) => sum + (weapon.encumbrance ?? 0), 0)
        + parts.attachments.reduce((sum, { key }) => sum + (definitions.attachments.get(key)?.encumbrance ?? 0), 0);
    const isArmor = definition.soak !== undefined || definition.defense !== undefined;
    const quality = isArmor ? Math.sign(sumMods(mods, 'INFERIOR')) - Math.sign(sumMods(mods, 'SUPERIOR')) : 0;
    const total = start + quality + sumMods(mods, 'ENCADD') - sumMods(mods, 'ENCSUB') - 2 * sumMods(mods, 'ENCSUB2');
    return Math.max(Math.min(start, 1), total);
}

const CHARACTERISTIC_NAMES: Record<string, string> = { BR: 'Brawn', AG: 'Agility', INT: 'Intellect', CUN: 'Cunning', WIL: 'Willpower', PR: 'Presence' };

/** A quality as on a character sheet, such as "Stun 3". */
export function qualityText(key: string, count: number, definitions: EquipmentDefinitions): string {
    const descriptor = definitions.descriptors.get(key);
    return (descriptor?.qualDesc ?? descriptor?.name ?? key).replace('{0}', String(count));
}

/** One line for mods that add up, such as "threshold by 6" for a backpack with three pouches. */
export function addUpMods(mods: readonly ItemMod[]): ItemMod[] {
    const lines: ItemMod[] = [];
    for (const mod of mods) {
        const same = lines.findIndex(line => !!mod.key && /(ADD|SUB)$/.test(mod.key) && line.key === mod.key && line.miscDesc === mod.miscDesc && line.weaponModifierIndex === mod.weaponModifierIndex);
        if (same < 0) lines.push(mod);
        else lines[same] = { ...lines[same], count: modCount(lines[same]) + modCount(mod) };
    }
    return lines;
}

/** A mod in words, still with OggDude's markup. */
export function modText(mod: ItemMod, definitions: EquipmentDefinitions): string {
    const count = modCount(mod);
    if (!mod.key) return mod.miscDesc?.trim() ?? '';
    const own = mod.miscDesc?.trim() ? ` (${mod.miscDesc.trim()})` : '';
    const [, action, quality] = /^(REMQUAL|SUBQUAL)(.+)$/.exec(mod.key) ?? [];
    if (quality) {
        const name = definitions.descriptors.get(quality)?.name.replace(/ Quality$/, '') ?? quality;
        return action === 'REMQUAL' ? `Removes the ${name} quality` : `${name} -${count}`;
    }
    const descriptor = definitions.descriptors.get(mod.key);
    if (descriptor) {
        const text = (descriptor.qualDesc ?? descriptor.modDesc ?? descriptor.name).replace('{0}', String(count));
        if (mod.key === 'QUALADVSUB') return text.replace('{1}', mod.miscDesc?.trim() || 'Quality');
        // "Sunder" on its own doesn't say whether it's there already.
        return (descriptor.isQuality ? `${text} quality` : text) + own;
    }
    const skill = definitions.skills.get(mod.key);
    if (skill) return mod.skillIsCareer ? `${skill.name} becomes a career skill` : `${skill.name} +${count}${own}`;
    if (CHARACTERISTIC_NAMES[mod.key]) return `${CHARACTERISTIC_NAMES[mod.key]} +${count}${own}`;
    const talent = definitions.talents.get(mod.key);
    return `${talent ? `Talent: ${talent.name}` : mod.key}${count > 1 ? ` ${count}` : ''}${own}`;
}
