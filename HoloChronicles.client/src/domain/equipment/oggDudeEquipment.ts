import type { Character } from '@/types/character';
import {
    ITEM_KINDS, type AttachmentDefinition, type CraftedItem, type ItemDefinition, type ItemKind, type ItemMod, type OwnedAttachment, type OwnedItem, type OwnedMod,
    type Schematic,
} from '@/types/equipment';
import { add, child, ensure, listOf, readFlag, readKeys, readNumber, readText, write, writeAll } from '@/domain/character/oggDudeXml';
import { isCraftedItem } from '@/domain/character/validation';
import { newRandomId } from '@/lib/randomId';
import { getItemDefinition, isLooseCrystal, type EquipmentDefinitions } from './definitions';

// The equipment in OggDude's character files. Crafted items are whole items there, because he doesn't keep how they were
// made. Crystals that aren't in a lightsaber are too, because he only has them as attachments. How something was made and
// which crystal it is goes in our own element, so that it comes back with the character.

const LISTS: Record<ItemKind, { list: string; item: string; custom: string }> = {
    weapon: { list: 'Weapons', item: 'CharWeapon', custom: 'CustomWeap' },
    armor: { list: 'Armor', item: 'CharArmor', custom: 'CustomArmor' },
    gear: { list: 'Gear', item: 'CharGear', custom: 'CustomGear' },
};
const CRAFTED = 'Crafted';
const CRYSTALS = 'Crystals';

const words = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const isSameMod = (mod: ItemMod, key: string, text: string) => (mod.key ?? '') === key && words(mod.miscDesc) === words(text);

/** The fists and claws that every character has. OggDude adds them himself. */
const isInnate = (element: Element) => readFlag(element, 'Innate') || readText(element, 'Key') === 'UNARMED';

// Reading.

/** Also gives an id to every item without one, so that an export can find it again. */
export function readEquipment(root: Element, attachments: readonly AttachmentDefinition[], ours?: Element): OwnedItem[] {
    const crafted = new Map(listOf(ours, CRAFTED).map(element => [readText(element, 'Key'), readText(element, 'Data')]));
    const crystals = new Map(listOf(ours, CRYSTALS).map(element => [readText(element, 'Key'), readText(element, 'CrystalKey')]));
    return ITEM_KINDS.flatMap(kind => listOf(root, LISTS[kind].list).flatMap(element => {
        if (!isInnate(element) && !readText(element, 'Key')) write(element, 'Key', newRandomId());
        const item = readItem(element, kind, new Map(attachments.map(attachment => [attachment.key, attachment])));
        if (!item) return [];
        const how = readCrafted(crafted.get(item.id));
        const crystal = kind === 'gear' && crystals.get(item.id);
        if (!item.custom || (!how && !crystal)) return [item];
        const { custom: _, ...rest } = item;
        return [how ? { ...rest, crafted: how } : { ...rest, key: crystal as string }];
    }));
}

function readCrafted(data: string | undefined): CraftedItem | null {
    try {
        const crafted: unknown = data ? JSON.parse(data) : null;
        if (isCraftedItem(crafted)) return crafted;
    } catch {
        // changed by hand
    }
    return null; // then only the finished item is known
}

/** Null for what isn't an item that the app can show. */
function readItem(element: Element, kind: ItemKind, attachments: ReadonlyMap<string, AttachmentDefinition>): OwnedItem | null {
    const key = readText(element, 'ItemKey');
    const custom = key ? null : child(element, LISTS[kind].custom);
    if (isInnate(element) || (!key && !custom)) return null;
    const name = readText(element, 'Rename');
    const notes = readText(element, 'Notes');
    const extraHardPoints = readNumber(element, 'AddlHP');
    return {
        id: readText(element, 'Key'), kind, key,
        count: readNumber(element, 'Count') || 1,
        equipped: readFlag(element, 'Equipped'),
        carried: readFlag(element, 'Held') || readFlag(element, 'Equipped'),
        ...(name && { name }), ...(notes && { notes }), ...(extraHardPoints && { extraHardPoints }),
        attachments: listOf(element, 'PurchasedAttachments').map(attachment => readAttachment(attachment, attachments)),
        ...(custom && { custom: readCustomItem(custom, kind) }),
    };
}

function readAttachment(element: Element, definitions: ReadonlyMap<string, AttachmentDefinition>): OwnedAttachment {
    const key = readText(element, 'AttachKey');
    const added = definitions.get(key)?.addedMods ?? [];
    const mods = new Map<number, OwnedMod>();
    const count = (modKey: string, text: string, field: 'installed' | 'failed') => {
        const room = (index: number) => (added[index].count || 1) - (mods.get(index)?.installed ?? 0) - (mods.get(index)?.failed ?? 0);
        const index = added.findIndex((mod, position) => isSameMod(mod, modKey, text) && room(position) > 0);
        if (index < 0) return;
        const mod = mods.get(index) ?? { index, installed: 0 };
        mods.set(index, { ...mod, [field]: (mod[field] ?? 0) + 1 });
    };
    for (const mod of listOf(element, 'PurchasedMods')) count(readText(mod, 'Key'), readText(mod, 'MiscDesc'), 'installed');
    for (const failed of listOf(element, 'FailedMods')) {
        // Such as "ACCURATE_1_": the key, which copy of the mod it is, and the text.
        const [, modKey, text] = /^(.*?)_-?\d+_([\s\S]*)$/.exec(words(readText(failed, 'Key'))) ?? [];
        if (modKey !== undefined && readText(failed, 'Value').trim() !== 'false') count(modKey, text, 'failed');
    }
    return { key, ...(readFlag(element, 'BuiltIn') && { builtIn: true }), mods: [...mods.values()].sort((a, b) => a.index - b.index) };
}

/** Numbers and texts of a custom item: our name and OggDude's. */
const CUSTOM_NUMBERS = [
    ['price', 'Price'], ['rarity', 'Rarity'], ['encumbrance', 'Encumbrance'], ['hp', 'HP'], ['damage', 'Damage'], ['damageAdd', 'DamageAdd'], ['crit', 'Crit'],
    ['soak', 'Soak'], ['defense', 'Defense'],
] as const;
const CUSTOM_TEXTS = [['type', 'Type'], ['skillKey', 'SkillKey'], ['rangeValue', 'RangeValue'], ['hands', 'Hands']] as const;

function readCustomItem(element: Element, kind: ItemKind): ItemDefinition {
    const mods = (name: string) => listOf(element, name).map(mod => ({
        ...(readText(mod, 'Key') && { key: readText(mod, 'Key') }), ...(readText(mod, 'Count') && { count: readNumber(mod, 'Count') }),
        ...(readText(mod, 'MiscDesc') && { miscDesc: readText(mod, 'MiscDesc') }),
    }));
    return {
        key: '', name: readText(element, 'Name'), description: words(readText(element, 'Description')),
        ...Object.fromEntries(CUSTOM_TEXTS.map(([field, name]) => [field, readText(element, name)]).filter(([, value]) => value)),
        ...Object.fromEntries(CUSTOM_NUMBERS.map(([field, name]) => [field, readNumber(element, name)]).filter(([, value]) => value)),
        ...(readFlag(element, 'Restricted') && { restricted: true }),
        categories: readKeys(element, 'Categories'), baseMods: mods('BaseMods'),
        ...(kind === 'weapon' && { qualities: mods('Qualities') }),
    };
}

export const readSchematics = (root: Element): Schematic[] => listOf(root, 'Schematics').map(schematic => ({
    templateKey: readText(schematic, 'TemplateKey'),
    level: readNumber(schematic, 'Level'),
}));

// Writing.

/** Items that are still there keep what the app doesn't know about them, such as damage or what's stored inside. */
export function writeEquipment(root: Element, character: Character, definitions: EquipmentDefinitions, ours: Element) {
    for (const kind of ITEM_KINDS) {
        const list = ensure(root, LISTS[kind].list);
        const items = character.equipment.filter(item => item.kind === kind);
        for (const element of Array.from(list.children)) {
            if (readItem(element, kind, definitions.attachments) && !items.some(item => item.id === readText(element, 'Key'))) element.remove();
        }
        for (const item of items) {
            const element = Array.from(list.children).find(entry => readText(entry, 'Key') === item.id) ?? add(list, LISTS[kind].item);
            writeItem(element, item, definitions);
        }
    }
    child(ours, CRAFTED)?.remove();
    const crafted = character.equipment.filter(item => item.crafted);
    for (const { id, crafted: how } of crafted) writeAll(add(ensure(ours, CRAFTED), 'Item'), { Key: id, Data: JSON.stringify(how) });
    child(ours, CRYSTALS)?.remove();
    for (const { id, key } of character.equipment.filter(item => isLooseCrystal(item, definitions))) {
        writeAll(add(ensure(ours, CRYSTALS), 'Item'), { Key: id, CrystalKey: key });
    }

    const schematics = ensure(root, 'Schematics');
    for (const { templateKey, level } of character.schematics ?? []) {
        const schematic = Array.from(schematics.children).find(element => readText(element, 'TemplateKey') === templateKey)
            ?? writeAll(add(schematics, 'CharSchematic'), { TemplateKey: templateKey });
        ensure(schematic, 'Level').textContent = String(level);
    }
}

function writeItem(element: Element, item: OwnedItem, definitions: EquipmentDefinitions) {
    const before = readItem(element, item.kind, definitions.attachments);
    const isCrystal = isLooseCrystal(item, definitions);
    ensure(element, 'ItemKey').textContent = isCrystal ? '' : item.key;
    writeAll(element, {
        Key: item.id, Equipped: item.equipped, Held: item.carried, Count: item.count, AddlHP: item.extraHardPoints, Rename: item.name, Notes: item.notes,
    });
    if (JSON.stringify(before?.attachments ?? []) !== JSON.stringify(item.attachments)) {
        const old = listOf(element, 'PurchasedAttachments').map(attachment => ({ attachment, text: JSON.stringify(readAttachment(attachment, definitions.attachments)) }));
        const list = ensure(element, 'PurchasedAttachments');
        list.replaceChildren();
        for (const attachment of item.attachments) {
            // One that didn't change stays exactly as it was.
            const same = old.findIndex(({ text }) => text === JSON.stringify(attachment));
            if (same >= 0) list.appendChild(old.splice(same, 1)[0].attachment);
            else writeAttachment(add(list, 'CharItemAttachment'), attachment, definitions.attachments.get(attachment.key));
        }
        if (!item.attachments.length) list.remove();
    }
    const definition = (item.crafted || isCrystal) && getItemDefinition(item, definitions);
    if (definition) writeCustomItem(element, item.kind, definition);
}

const writeMod = (element: Element, mod: ItemMod, id: string, count: number, copy = 0) => writeAll(element, {
    Key: mod.key, Count: count, Index: copy, MiscDesc: mod.miscDesc, QualSet: mod.qualSet, QualReplace: mod.qualReplace, ID: id,
    ...(mod.weaponModifierIndex !== undefined && { WeaponModifierIndex: String(mod.weaponModifierIndex) }),
});

function writeAttachment(element: Element, attachment: OwnedAttachment, definition: AttachmentDefinition | undefined) {
    write(element, 'AttachKey', attachment.key);
    write(element, 'BuiltIn', attachment.builtIn);
    const base = (definition?.baseMods ?? []).map(mod => ({ mod, id: crypto.randomUUID?.() ?? newRandomId(), count: mod.count || 1 }));
    const added = attachment.mods.flatMap(({ index, installed, failed = 0 }) => {
        const mod = definition?.addedMods?.[index];
        return mod ? [{ mod, id: crypto.randomUUID?.() ?? newRandomId(), count: installed, failed }] : [];
    });
    const installed = added.filter(({ count }) => count > 0);
    // OggDude leaves out empty lists.
    if (base.length + installed.length) {
        const all = add(element, 'AllMods');
        for (const { mod, id, count } of [...base, ...installed]) writeMod(add(all, 'Mod'), mod, id, count);
    }
    if (installed.length) {
        const list = add(element, 'PurchasedMods');
        for (const { mod, id, count } of installed) for (let copy = 0; copy < count; copy++) writeMod(add(list, 'Mod'), mod, id, 1, copy);
    }
    if (base.length) {
        const list = add(element, 'BaseMods');
        for (const { mod, id, count } of base) writeMod(add(list, 'ItemDescInfo'), mod, id, count);
    }
    for (const { mod, count, failed } of added) for (let copy = count; copy < count + failed; copy++) {
        const entry = add(ensure(element, 'FailedMods'), 'Item');
        write(add(entry, 'Key'), 'string', `${mod.key ?? ''}_${copy}_${mod.miscDesc ?? ''}`);
        write(add(entry, 'Value'), 'boolean', true);
    }
}

function writeCustomItem(element: Element, kind: ItemKind, definition: ItemDefinition) {
    child(element, LISTS[kind].custom)?.remove();
    const custom = writeAll(add(element, LISTS[kind].custom), { Name: definition.name, Description: definition.description });
    writeAll(custom, Object.fromEntries(CUSTOM_TEXTS.map(([field, name]) => [name, definition[field]])));
    writeAll(custom, Object.fromEntries(CUSTOM_NUMBERS.map(([field, name]) => [name, definition[field]])));
    write(custom, 'Restricted', definition.restricted);
    const categories = add(custom, 'Categories');
    for (const category of definition.categories ?? []) add(categories, 'Category').textContent = category;
    const mods = (name: string, itemName: string, list: ItemMod[] | undefined) => {
        if (!list?.length) return;
        const parent = add(custom, name);
        for (const mod of list) writeAll(add(parent, itemName), { Key: mod.key, Count: mod.count, MiscDesc: mod.miscDesc });
    };
    mods('BaseMods', 'Mod', definition.baseMods);
    if (kind === 'weapon') mods('Qualities', 'Quality', definition.qualities);
}
