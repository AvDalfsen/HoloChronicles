import type {
    CraftedEffect, CraftedItem, CraftImprovement, CraftingResults, CraftSkillChoice, CraftTemplate, ItemDefinition, ItemKind, ItemMod, Schematic,
} from '@/types/equipment';
import type { Skill } from '@/types/skill';
import type { EquipmentDefinitions } from './definitions';
import { RANGES } from './itemStats';

/** What can be made here, by OggDude's type of template. Droids, vehicles and fortifications aren't equipment. */
export const CRAFT_CATEGORIES: Record<string, string> = {
    ctMeleeBrawl: 'Melee weapon', ctRanged: 'Ranged weapon', ctLightsaber: 'Lightsaber', ctArmor: 'Armor',
    ctGadget: 'Gadget', ctCyber: 'Cybernetic', ctAlchemyPotion: 'Potion', ctAlchemyTalisman: 'Talisman',
};
/** These add Force dice to the check, so light and dark side points can be spent too. */
export const usesForceDice = (template: CraftTemplate) => template.tempType.startsWith('ctAlchemy');

export const NO_RESULTS: CraftingResults = { advantage: 0, triumph: 0, despair: 0, light: 0, dark: 0 };

export function getTemplateKind(template: CraftTemplate): ItemKind | null {
    return template.weaponProfile ? 'weapon' : template.armorProfile ? 'armor' : template.gearProfile ? 'gear' : null;
}

export interface CraftingCheck {
    skillKey: string;
    difficulty: number;
}

/** The checks to choose from. A schematic lowers the difficulty. */
export function getCraftingChecks(template: CraftTemplate, schematics: readonly Schematic[] = []): CraftingCheck[] {
    const level = schematics.find(schematic => schematic.templateKey === template.key)?.level ?? 0;
    return (template.checkSkills ?? []).map((skillKey, index) => ({ skillKey, difficulty: Math.max(0, (template.checkDifficulties?.[index] ?? 0) - level) }));
}

/** The skills to pick from, or null when the effect or template needs none. */
export function getSkillChoices(choice: CraftSkillChoice | undefined, definitions: EquipmentDefinitions): Skill[] | null {
    if (!choice) return null;
    const skills = [...definitions.skills.values()];
    const { typeValue = 'stNone', skillList = [] } = choice;
    return skills.filter(skill => skillList.length ? skillList.includes(skill.key) : typeValue === 'stNone' || skill.typeValue === typeValue)
        .sort((a, b) => a.name.localeCompare(b.name));
}

/** What has to be picked with an effect. */
export type EffectChoice = { type: 'skill'; skills: Skill[] } | { type: 'attachment' } | { type: 'text'; label: string } | null;

export function getEffectChoice(improvement: CraftImprovement, definitions: EquipmentDefinitions): EffectChoice {
    if (improvement.integralAttachment) return { type: 'attachment' };
    if (improvement.inbuiltWeapon) return { type: 'text', label: 'Which weapon is built in' };
    if (improvement.inbuiltItem) return { type: 'text', label: 'What it is built into' };
    const skills = getSkillChoices(improvement.restrictive ?? improvement.specialEmb ?? improvement.tool ?? improvement.craftsmanship
        ?? (improvement.safety ? {} : undefined), definitions);
    return skills && { type: 'skill', skills };
}

/** How often an effect can be picked. One with a choice remembers a single choice. */
export function getEffectLimit(improvement: CraftImprovement, definitions: EquipmentDefinitions): number {
    return improvement.selectCount || (getEffectChoice(improvement, definitions) ? 1 : 20);
}

/** The description for this count: {0} is the count, {1} setback dice and {2} boost dice. */
export function effectText(text: string, count: number): string {
    return text.replaceAll('{0}', String(count)).replaceAll('{1}', '[SE]'.repeat(count)).replaceAll('{2}', '[BO]'.repeat(count));
}
export const improvementText = (improvement: CraftImprovement, count: number) =>
    effectText(improvement.description ?? '', Math.max(1, count) * (improvement.displayCountMult || 1));

/** Whether it helps, as opposed to a flaw that the GM picks. */
export const isGood = (improvement: CraftImprovement) =>
    (improvement.costAdvThr || improvement.costTriDes || improvement.costLightDark || 0) > 0;

type Symbols = [first: number, second: number, third: number];

/**
 * Spread the cost of the picked effects over the symbols. Each effect can be paid in full with one kind: advantage, a Triumph or
 * light side points, or their opposites for flaws. When they fit, the way that keeps the most Triumphs is used. When they
 * don't, everything is paid with the first kind, and what's left is below zero.
 */
function settle(costs: Symbols[], budget: Symbols): { left: Symbols; fits: boolean } {
    // Every way to pay for the effects so far, by what's spent.
    let ways = new Map<string, Symbols>([['0,0,0', [0, 0, 0]]]);
    for (const cost of costs) {
        const next = new Map<string, Symbols>();
        for (const spent of ways.values()) cost.forEach((price, kind) => {
            if (!price || spent[kind] + price > budget[kind]) return;
            const total: Symbols = [...spent];
            total[kind] += price;
            next.set(total.join(), total);
        });
        ways = next;
    }
    const best = [...ways.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
    const spent = best ?? costs.reduce<Symbols>((sum, cost) => {
        const kind = cost.findIndex(price => price > 0);
        if (kind >= 0) sum[kind] += cost[kind];
        return sum;
    }, [0, 0, 0]);
    return { left: [budget[0] - spent[0], budget[1] - spent[1], budget[2] - spent[2]], fits: !!best };
}

export interface CraftingBalance {
    /** What's left of each symbol. Below zero when too much is spent. */
    left: { advantage: number; triumph: number; light: number; threat: number; despair: number; dark: number };
    overspent: boolean;
}

export function getCraftingBalance(effects: readonly CraftedEffect[], results: CraftingResults, definitions: EquipmentDefinitions): CraftingBalance {
    const costs = (good: boolean) => effects.flatMap(({ key, count }) => {
        const improvement = definitions.improvements.get(key);
        if (!improvement || isGood(improvement) !== good) return [];
        const cost: Symbols = [Math.abs(improvement.costAdvThr ?? 0), Math.abs(improvement.costTriDes ?? 0), Math.abs(improvement.costLightDark ?? 0)];
        return Array.from({ length: count }, () => cost);
    });
    const good = settle(costs(true), [Math.max(0, results.advantage), results.triumph, results.light]);
    const bad = settle(costs(false), [Math.max(0, -results.advantage), results.despair, results.dark]);
    return {
        left: { advantage: good.left[0], triumph: good.left[1], light: good.left[2], threat: bad.left[0], despair: bad.left[1], dark: bad.left[2] },
        overspent: !good.fits || !bad.fits,
    };
}

export interface CraftedResult {
    template: CraftTemplate;
    kind: ItemKind;
    definition: ItemDefinition;
    /** The price of the materials, with what the effects save or add. */
    cost: number;
    /** How many come out of it. */
    copies: number;
    /** How many levels its schematic improves. */
    schematicLevels: number;
}

/** Add to a quality, or give it to the item when it doesn't have it. */
function addQuality(qualities: ItemMod[], mod: ItemMod): ItemMod[] {
    const existing = qualities.find(quality => quality.key === mod.key);
    const cap = mod.index || Infinity;
    if (!existing) return [...qualities, { key: mod.key, ...(mod.count && { count: mod.count }) }];
    if (!mod.count) return qualities;
    const before = existing.count ?? 0;
    return qualities.map(quality => quality === existing ? { ...quality, count: Math.max(before, Math.min(cap, before + (mod.craftIncrement ?? 1))) } : quality);
}

function changeQuality(qualities: ItemMod[], key: string, change: (count: number) => number): ItemMod[] {
    return qualities.flatMap(quality => {
        if (quality.key !== key) return [quality];
        const count = change(quality.count ?? 1);
        return count > 0 ? [{ ...quality, count }] : [];
    });
}

/** The finished item. Null when the game data doesn't have its template (any more). */
export function buildCraftedItem(crafted: CraftedItem, definitions: EquipmentDefinitions): CraftedResult | null {
    const template = definitions.templates.get(crafted.templateKey);
    const kind = template && getTemplateKind(template);
    if (!template || !kind) return null;
    const profile = template.weaponProfile ?? template.armorProfile ?? template.gearProfile!;
    const skillName = definitions.skills.get(crafted.skillKey ?? '')?.name ?? 'chosen skill';
    const item: ItemDefinition = {
        ...profile, key: '', name: template.name, sources: template.sources, description: crafted.description ?? '',
        rarity: template.materialRarity, restricted: template.materialRestricted,
        qualities: [...profile.qualities ?? []], categories: [...profile.categories ?? []],
        baseMods: (profile.baseMods ?? []).map(mod => mod.miscDesc ? { ...mod, miscDesc: mod.miscDesc.replaceAll('{0}', skillName) } : mod),
    };
    if (template.templateSkillRank && crafted.skillKey) item.baseMods!.push({ key: crafted.skillKey, count: template.templateSkillRank });
    let discount = 0, pricePercent = 100, copies = 1, schematicLevels = 0;

    for (const { key, count, choice } of crafted.effects) {
        const improvement = definitions.improvements.get(key);
        if (!improvement || count < 1) continue;
        discount += (improvement.materialCostDiscount ?? 0) * count;
        pricePercent += (improvement.priceChangePercent ?? 0) * count;
        copies += (improvement.duplicateItem ?? 0) * count;
        if (improvement.schematic) schematicLevels += count;
        applyEffect(item, kind, improvement, count, choice, definitions);
    }
    const materials = template.materialCost ?? 0;
    item.price = crafted.price ?? Math.round(materials * pricePercent / 100);
    return { template, kind, definition: item, cost: Math.round(materials * (100 - discount) / 100), copies, schematicLevels };
}

function applyEffect(item: ItemDefinition, kind: ItemKind, improvement: CraftImprovement, count: number, choice: string | undefined, definitions: EquipmentDefinitions) {
    const { encumbranceChange = 0, hpChange = 0, soakChange = 0, damChange = 0, damAddChange = 0, critChange = 0, rangeChange = 0 } = improvement;
    let explained = false;
    /** A line on the item for what has no number, such as a flaw that the GM can use. */
    const explain = (text: string) => {
        explained = true;
        item.baseMods!.push({ miscDesc: text });
    };
    const change = <K extends 'encumbrance' | 'hp' | 'soak' | 'damage' | 'damageAdd' | 'crit'>(field: K, amount: number, minimum = 0) => {
        if (!amount) return;
        explained = true;
        const before = item[field] ?? 0;
        item[field] = Math.max(Math.min(before, minimum), before + amount * count);
    };
    change('encumbrance', encumbranceChange, 1);
    change('hp', hpChange + (improvement.integralAttachment ? 1 : 0));
    change('soak', soakChange);
    change('damage', damChange);
    change('damageAdd', damAddChange);
    change('crit', critChange, 1);
    if (rangeChange) {
        explained = true;
        const range = RANGES.indexOf(item.rangeValue as typeof RANGES[number]);
        if (range >= 0) item.rangeValue = RANGES[Math.min(RANGES.length - 1, Math.max(0, range + rangeChange * count))];
    }
    if (improvement.twoHands) {
        item.hands = 'whTwoHanded';
        // The data gives the extra damage of a lightsaber as a mod, but only describes that of a melee weapon.
        if (!improvement.mods?.length) change('damageAdd', 1);
    }

    const has = (key: string) => item.qualities!.some(quality => quality.key === key);
    if (improvement.counterweight || improvement.delicateBalance) {
        explained = true;
        const [from, to] = improvement.counterweight ? ['UNWIELDY', 'CUMBERSOME'] : ['CUMBERSOME', 'UNWIELDY'];
        if (improvement.counterweight) change('encumbrance', 1);
        item.qualities = item.qualities!.map(quality => quality.key === from ? { ...quality, key: to } : quality);
    }
    for (let time = 0; time < count; time++) {
        if (improvement.crossguard) item.qualities = addQuality(item.qualities!, { key: 'DEFENSIVE', count: 1 });
        if (improvement.poorFocusing) {
            explained = true;
            item.qualities = has('ACCURATE') ? changeQuality(item.qualities!, 'ACCURATE', ranks => ranks - 1) : addQuality(item.qualities!, { key: 'INACCURATE', count: 1 });
        }
        if (improvement.limitedAmmoGood || improvement.limitedAmmoBad) {
            explained = true;
            if (has('LIMITEDAMMO')) item.qualities = changeQuality(item.qualities!, 'LIMITEDAMMO', ranks => Math.max(1, ranks + (improvement.limitedAmmoGood ? 1 : -1)));
            else if (improvement.limitedAmmoBad) item.qualities = addQuality(item.qualities!, { key: 'LIMITEDAMMO', count: 5 });
        }
    }

    for (const mod of improvement.mods ?? []) {
        if (!mod.key) explain(effectText(mod.miscDesc ?? '', count * (mod.craftMultiplier || improvement.displayCountMult || 1)));
        else if (kind === 'weapon' && definitions.descriptors.get(mod.key)?.isQuality) {
            explained = true;
            for (let time = 0; time < count; time++) item.qualities = addQuality(item.qualities!, mod);
        } else {
            explained = true;
            item.baseMods!.push({ key: mod.key, count: (mod.count || 1) * count });
        }
    }
    if (improvement.addedCategories || improvement.removedCategories) {
        item.categories = [...item.categories!.filter(category => !improvement.removedCategories?.includes(category)), ...improvement.addedCategories ?? []];
    }
    // Effects on the making itself, such as strain for the crafter, don't belong on the item.
    if (explained && !improvement.crossguard) return;
    const picked = getEffectChoice(improvement, definitions);
    if (!improvement.affectsCost || picked?.type === 'attachment') return;
    const name = picked?.type === 'skill' ? definitions.skills.get(choice ?? '')?.name : choice;
    explain(`[B]${improvement.name}[b]${picked ? ` (${name || 'not chosen yet'})` : ''}. ${improvementText(improvement, count)}`);
}
