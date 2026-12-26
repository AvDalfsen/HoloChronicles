import type { Character } from '@/types/character';
import type { CraftedItem, ItemDefinition, ItemKind, OwnedAttachment, OwnedItem, Schematic } from '@/types/equipment';
import { newRandomId } from '@/lib/randomId';
import { getAttachmentProblem, hasOwnAttachments } from './attachments';
import { buildCraftedItem } from './crafting';
import { getItemDefinition, isLooseCrystal, type EquipmentDefinitions } from './definitions';
import { withEquipment } from './totals';

export const MAX_COUNT = 999;

/** `price` is what the player pays or gets for the whole change. Zero when it's free. */
export type EquipmentChange =
    | { type: 'add'; kind: ItemKind; key: string; count: number; price: number }
    | { type: 'remove'; id: string; count: number; price: number }
    | { type: 'equip'; id: string; equipped: boolean }
    | { type: 'carry'; id: string; carried: boolean }
    | { type: 'describe'; id: string; name?: string; notes?: string }
    /** A crystal has to be in the equipment already, and goes back there when it's taken off. */
    | { type: 'attach'; id: string; key: string; price: number }
    | { type: 'detach'; id: string; index: number; price: number }
    | { type: 'mod'; id: string; attachment: number; mod: number; installed: number; failed: number; price: number; /** Gives the price back instead. */ refunds?: boolean }
    /** `replaces` is the id of the crafted item that this one is a new version of. */
    | { type: 'craft'; crafted: CraftedItem; name: string; price: number; replaces?: string };

export type EquipmentChangeResult =
    /** `id` is the item that was added or changed. */
    | { ok: true; character: Character; id: string }
    | { ok: false; code: 'missing-definition' | 'invalid-change' | 'insufficient-credits' | 'no-room'; message: string };

const reject = (code: Extract<EquipmentChangeResult, { ok: false }>['code'], message: string): EquipmentChangeResult => ({ ok: false, code, message });
const isPrice = (price: number) => Number.isSafeInteger(price) && price >= 0;
const isCount = (count: number, least = 1) => Number.isSafeInteger(count) && count >= least && count <= MAX_COUNT;

/** Items that can be changed are kept apart, because each can get its own attachments. */
const stacks = (kind: ItemKind, definition: ItemDefinition, definitions: EquipmentDefinitions) =>
    !definition.hp && !definition.builtInAttachments?.length && !hasOwnAttachments(kind, definition, definitions);

function createItem(kind: ItemKind, key: string, count: number, definition: ItemDefinition): OwnedItem {
    return {
        id: newRandomId(), kind, key, count, equipped: false, carried: true,
        attachments: (definition.builtInAttachments ?? []).map(attachment => ({ key: attachment, builtIn: true, mods: [] })),
    };
}

/** The same item without anything of its own, which more of them can be added to. */
const findStack = (equipment: readonly OwnedItem[], kind: ItemKind, key: string) =>
    equipment.find(item => item.kind === kind && item.key === key && !item.name && !item.notes && !item.attachments.length);

/** Change what a character owns, and what it adds to the character. Nothing is mutated. */
export function planEquipmentChange(character: Character, change: EquipmentChange, definitions: EquipmentDefinitions): EquipmentChangeResult {
    const price = 'price' in change ? change.price : 0;
    if (!isPrice(price)) return reject('invalid-change', 'Enter a price of 0 credits or more.');
    const pays = change.type !== 'remove' && change.type !== 'detach' && !(change.type === 'mod' && change.refunds);
    const credits = character.credits + (pays ? -price : price);
    // Sandbox mode is for trying things out, so it doesn't stop at the money either.
    if (pays && price > 0 && credits < 0 && !character.unlimitedExperience) {
        return reject('insufficient-credits', `This costs ${price} credits, and you have ${character.credits}.`);
    }
    const finish = (equipment: OwnedItem[], id: string, extra: Partial<Character> = {}): EquipmentChangeResult =>
        ({ ok: true, character: { ...withEquipment(character, equipment, definitions), credits, ...extra }, id });

    if (change.type === 'add') {
        const definition = definitions.items[change.kind].get(change.key);
        if (!definition) return reject('missing-definition', 'This item is missing from the game data.');
        if (!isCount(change.count)) return reject('invalid-change', `Enter a number from 1 to ${MAX_COUNT}.`);
        if (!stacks(change.kind, definition, definitions)) {
            const items = Array.from({ length: change.count }, () => createItem(change.kind, change.key, 1, definition));
            return finish([...character.equipment, ...items], items[0].id);
        }
        const same = findStack(character.equipment, change.kind, change.key);
        if (!same) {
            const item = createItem(change.kind, change.key, change.count, definition);
            return finish([...character.equipment, item], item.id);
        }
        if (!isCount(same.count + change.count)) return reject('invalid-change', `You can have at most ${MAX_COUNT} of an item.`);
        return finish(character.equipment.map(item => item === same ? { ...item, count: item.count + change.count } : item), same.id);
    }
    if (change.type === 'craft') return planCraft(character, change, definitions, finish);

    const item = character.equipment.find(entry => entry.id === change.id);
    if (!item) return reject('invalid-change', 'You don\'t have this item any more.');
    const update = (changes: Partial<OwnedItem>) =>
        finish(character.equipment.map(entry => entry === item ? { ...entry, ...changes } : entry), item.id);
    const definition = getItemDefinition(item, definitions);

    switch (change.type) {
        case 'remove':
            if (!isCount(change.count) || change.count > item.count) return reject('invalid-change', `You have ${item.count} of this item.`);
            return change.count < item.count ? update({ count: item.count - change.count }) : finish(character.equipment.filter(entry => entry !== item), item.id);
        case 'carry':
            // What isn't there can't be in use.
            return update({ carried: change.carried, equipped: item.equipped && change.carried });
        case 'equip': {
            if (!change.equipped) return update({ equipped: false });
            // Only one suit gives its soak. What has none of its own, such as a deflector shield, can go with a suit.
            const isSuit = (entry: OwnedItem) => entry.kind === 'armor' && !!getItemDefinition(entry, definitions)?.soak;
            return finish(character.equipment.map(entry => {
                if (entry === item) return { ...entry, equipped: true, carried: true };
                // Another suit of armor comes off, but stays with the character.
                return entry.equipped && isSuit(item) && isSuit(entry) ? { ...entry, equipped: false } : entry;
            }), item.id);
        }
        case 'describe':
            return update({
                ...('name' in change && { name: change.name?.trim() || undefined }),
                ...('notes' in change && { notes: change.notes?.trim() ? change.notes : undefined }),
            });
        case 'attach': {
            const attachment = definitions.attachments.get(change.key);
            if (!definition || !attachment) return reject('missing-definition', 'This item or attachment is missing from the game data.');
            if (item.count > 1) return reject('invalid-change', 'Attachments go on one item, and this is a stack.');
            const problem = getAttachmentProblem(attachment, item.kind, definition, item, definitions);
            if (problem) return reject('no-room', problem);
            const attachments = [...item.attachments, { key: change.key, mods: [] }];
            if (!attachment.isCrystal) return update({ attachments });
            const crystal = character.equipment.find(entry => entry.key === change.key && isLooseCrystal(entry, definitions));
            if (!crystal) return reject('invalid-change', 'You don\'t have this crystal.');
            return finish(character.equipment.flatMap(entry => {
                if (entry === crystal) return crystal.count > 1 ? [{ ...crystal, count: crystal.count - 1 }] : [];
                return [entry === item ? { ...item, attachments } : entry];
            }), item.id);
        }
        case 'detach': {
            const taken = item.attachments[change.index];
            if (!taken || taken.builtIn) return reject('invalid-change', 'This attachment can\'t be taken off.');
            const equipment = character.equipment.map(entry => entry === item ? { ...item, attachments: item.attachments.filter(attachment => attachment !== taken) } : entry);
            const crystal = definitions.attachments.get(taken.key)?.isCrystal && definitions.items.gear.get(taken.key);
            if (!crystal) return finish(equipment, item.id);
            const same = findStack(equipment, 'gear', taken.key);
            return finish(same ? equipment.map(entry => entry === same ? { ...same, count: same.count + 1 } : entry)
                : [...equipment, createItem('gear', taken.key, 1, crystal)], item.id);
        }
        case 'mod': {
            const attachment = item.attachments[change.attachment];
            const mod = attachment && definitions.attachments.get(attachment.key)?.addedMods?.[change.mod];
            if (!mod) return reject('missing-definition', 'This mod is missing from the game data.');
            if (!isCount(change.installed, 0) || !isCount(change.failed, 0) || change.installed + change.failed > (mod.count || 1)) {
                return reject('invalid-change', 'This mod can\'t be installed that many times.');
            }
            const mods = attachment.mods.filter(({ index }) => index !== change.mod);
            if (change.installed || change.failed) mods.push({ index: change.mod, installed: change.installed, ...(change.failed && { failed: change.failed }) });
            mods.sort((a, b) => a.index - b.index);
            return update({ attachments: item.attachments.map((entry, index) => index === change.attachment ? { ...entry, mods } : entry) });
        }
    }
}

/** The attachments that a crafted item gets for free while it's made. */
const craftedAttachments = (crafted: CraftedItem, definitions: EquipmentDefinitions): string[] => crafted.effects
    .filter(({ key, count, choice }) => count > 0 && choice && definitions.improvements.get(key)?.integralAttachment).map(({ choice }) => choice!);

function planCraft(character: Character, change: Extract<EquipmentChange, { type: 'craft' }>, definitions: EquipmentDefinitions,
    finish: (equipment: OwnedItem[], id: string, extra?: Partial<Character>) => EquipmentChangeResult): EquipmentChangeResult {
    const result = buildCraftedItem(change.crafted, definitions);
    if (!result) return reject('missing-definition', 'This template is missing from the game data.');
    const { crafted } = change;
    const name = change.name.trim() || undefined;
    const added: OwnedAttachment[] = craftedAttachments(crafted, definitions).map(key => ({ key, mods: [] }));

    if (change.replaces) {
        const old = character.equipment.find(item => item.id === change.replaces);
        if (!old?.crafted) return reject('invalid-change', 'You don\'t have this item any more.');
        const attachments = [...old.attachments];
        for (const key of craftedAttachments(old.crafted, definitions)) {
            const index = attachments.findIndex(attachment => attachment.key === key);
            if (index < 0) continue;
            // An attachment that stays keeps its mods.
            const [kept] = attachments.splice(index, 1);
            const same = added.findIndex(attachment => attachment.key === key);
            if (same >= 0) added[same] = kept;
        }
        const item: OwnedItem = { ...old, name, crafted, attachments: [...attachments, ...added] };
        return finish(character.equipment.map(entry => entry === old ? item : entry), old.id);
    }
    const items = Array.from({ length: result.copies }, () => ({
        ...createItem(result.kind, '', 1, result.definition), name, crafted, attachments: added,
    }));
    return finish([...character.equipment, ...items], items[0].id, result.schematicLevels
        ? { schematics: raiseSchematic(character.schematics ?? [], crafted.templateKey, result.schematicLevels) } : {});
}

function raiseSchematic(schematics: Schematic[], templateKey: string, levels: number): Schematic[] {
    const known = schematics.find(schematic => schematic.templateKey === templateKey);
    if (!known) return [...schematics, { templateKey, level: levels }];
    return schematics.map(schematic => schematic === known ? { ...schematic, level: schematic.level + levels } : schematic);
}
