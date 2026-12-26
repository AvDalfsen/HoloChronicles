import type { CharacteristicKey } from './character';

// The equipment data as the server sends it. It leaves out zeros, false and empty text, so nearly everything is optional.

/** Something that an item or attachment changes or can do: a key from ItemDescriptor, a skill, characteristic or talent, or only text. */
export interface ItemMod {
    key?: string;
    /** Missing means 1. */
    count?: number;
    miscDesc?: string;
    /** Sets a quality to at least this count, instead of adding to it. */
    qualSet?: boolean;
    /** Replaces the count of a quality. */
    qualReplace?: boolean;
    /** The mod changes this weapon in `weaponModifiers`, not the item itself. */
    weaponModifierIndex?: number;
    skillIsCareer?: boolean;
    /** In a crafting effect: how much is added when the item already has the quality. */
    craftIncrement?: number;
    craftMultiplier?: number;
    /** In a crafting effect: the highest count that it can give. */
    index?: number;
}

/** An extra weapon inside an item or attachment, such as a retractable blade. */
export interface WeaponModifier {
    unarmedName?: string;
    skillKey?: string;
    damage?: number;
    damageAdd?: number;
    crit?: number;
    rangeValue?: string;
    range?: string;
    hands?: string;
    noMelee?: boolean;
    encumbrance?: number;
    qualities?: ItemMod[];
    baseMods?: ItemMod[];
}

export const ITEM_KINDS = ['weapon', 'armor', 'gear'] as const;
export type ItemKind = typeof ITEM_KINDS[number];

/** A weapon, a suit of armor or a piece of gear. */
export interface ItemDefinition {
    key: string;
    name: string;
    description?: string;
    sources?: string[];
    type?: string;
    categories?: string[];
    price?: number;
    rarity?: number;
    restricted?: boolean;
    encumbrance?: number;
    /** Hard points. */
    hp?: number;
    baseMods?: ItemMod[];
    weaponModifiers?: WeaponModifier[];
    builtInAttachments?: string[];
    attachCostMult?: number;
    // Weapons
    skillKey?: string;
    damage?: number;
    /** Added to Brawn, for a weapon without damage of its own. */
    damageAdd?: number;
    crit?: number;
    rangeValue?: string;
    hands?: string;
    noMelee?: boolean;
    qualities?: ItemMod[];
    // Armor
    soak?: number;
    defense?: number;
}

export interface AttachmentDefinition {
    key: string;
    name: string;
    description?: string;
    sources?: string[];
    type: string;
    price?: number;
    rarity?: number;
    restricted?: boolean;
    encumbrance?: number;
    hp?: number;
    baseMods?: ItemMod[];
    /** Mods that can be installed later. One with a count can be installed that many times. */
    addedMods?: ItemMod[];
    weaponModifiers?: WeaponModifier[];
    itemLimit?: string[];
    skillLimit?: string[];
    typeLimit?: string[];
    categoryLimit?: string[];
    minEnc?: number;
    maxEnc?: number;
    minSoak?: number;
    maxSoak?: number;
    minDefense?: number;
    maxDefense?: number;
    /** The limit counts, also when it's zero. */
    forceMinDefense?: boolean;
    forceMaxDefense?: boolean;
    /** Qualities that the item can't have. */
    excludedMods?: string[];
    isCrystal?: boolean;
    juryRigged?: boolean;
    hidden?: boolean;
    useModPrice?: boolean;
    modPrice?: number;
}

/** What a mod key means. {0} in the text is the count. */
export interface ItemDescriptor {
    key: string;
    name: string;
    description?: string;
    modDesc?: string;
    qualDesc?: string;
    isQuality?: boolean;
    /** The quality has no count. */
    isBoolean?: boolean;
    isActiveQuality?: boolean;
}

/** Which skills can be picked for something: a type of skills, or a list. */
export interface CraftSkillChoice {
    typeValue?: string;
    skillCount?: number;
    skillList?: string[];
}

export interface CraftTemplate {
    key: string;
    name: string;
    description?: string;
    sources?: string[];
    tempType: string;
    checkSkills?: string[];
    /** One for each skill in `checkSkills`. */
    checkDifficulties?: number[];
    timeHours?: number;
    materialCost?: number;
    materialRarity?: number;
    materialRestricted?: boolean;
    weaponProfile?: Partial<ItemDefinition>;
    armorProfile?: Partial<ItemDefinition>;
    gearProfile?: Partial<ItemDefinition>;
    templateSkill?: CraftSkillChoice;
    templateSkillRank?: number;
}

/** Something to spend the symbols of a crafting check on. */
export interface CraftImprovement {
    key: string;
    name: string;
    description?: string;
    tempType: string;
    /** Advantage, or threat when it's negative. Zero or missing means that it can't be paid that way. */
    costAdvThr?: number;
    /** Triumphs, or Despairs when it's negative. */
    costTriDes?: number;
    /** Light side points, or dark side points when it's negative. */
    costLightDark?: number;
    /** How often it can be picked. Missing means any number of times. */
    selectCount?: number;
    displayCountMult?: number;
    /** Whether it says something about the finished item, instead of about making it. */
    affectsCost?: boolean;
    mods?: ItemMod[];
    encumbranceChange?: number;
    hpChange?: number;
    soakChange?: number;
    damChange?: number;
    damAddChange?: number;
    critChange?: number;
    rangeChange?: number;
    twoHands?: boolean;
    counterweight?: boolean;
    delicateBalance?: boolean;
    crossguard?: boolean;
    limitedAmmoGood?: boolean;
    limitedAmmoBad?: boolean;
    poorFocusing?: boolean;
    integralAttachment?: boolean;
    inbuiltItem?: boolean;
    inbuiltWeapon?: boolean;
    schematic?: boolean;
    duplicateItem?: number;
    /** A percentage of the material price: saved, or extra when it's negative. */
    materialCostDiscount?: number;
    priceChangePercent?: number;
    addedCategories?: string[];
    removedCategories?: string[];
    restrictive?: CraftSkillChoice;
    specialEmb?: CraftSkillChoice;
    tool?: CraftSkillChoice;
    craftsmanship?: CraftSkillChoice;
    safety?: boolean;
}

// What a character owns.

export interface OwnedItem {
    /** Tells copies of the same item apart (OggDude's Key). */
    id: string;
    kind: ItemKind;
    /** The item in the game data. Empty for a crafted or custom item. */
    key: string;
    count: number;
    /** In use, so that it gives its bonuses. */
    equipped: boolean;
    /** With the character, so that it counts for encumbrance (OggDude's Held). */
    carried: boolean;
    /** The player's own name for it. */
    name?: string;
    notes?: string;
    attachments: OwnedAttachment[];
    /** Hard points from talents, only read from an OggDude file for now (OggDude's AddlHP). */
    extraHardPoints?: number;
    /** How it was made. What it does is worked out from this, so it can still be changed. */
    crafted?: CraftedItem;
    /** A whole item from an OggDude file that isn't in the game data. */
    custom?: ItemDefinition;
}

export interface OwnedAttachment {
    key: string;
    /** It came with the item, so it takes no hard points. */
    builtIn?: boolean;
    mods: OwnedMod[];
}

export interface OwnedMod {
    /** Which one of the attachment's `addedMods`. */
    index: number;
    installed: number;
    /** Failed attempts. A failed mod can't be tried again. */
    failed?: number;
}

export interface CraftedItem {
    templateKey: string;
    /** For a template that is made for one skill, such as a tool. */
    skillKey?: string;
    effects: CraftedEffect[];
    results: CraftingResults;
    description?: string;
    /** What the player says it's worth, instead of the price of the materials. */
    price?: number;
}

export interface CraftedEffect {
    key: string;
    count: number;
    /** What was picked with it: a skill or attachment by key, or a text. */
    choice?: string;
}

/** What the player rolled to make something. */
export interface CraftingResults {
    /** Below zero for threat. */
    advantage: number;
    triumph: number;
    despair: number;
    light: number;
    dark: number;
}

/** Lowers the difficulty of making one kind of item. */
export interface Schematic {
    templateKey: string;
    level: number;
}

/** What the equipped items add to values that also have other sources. Kept on the character, because working it out needs the game data. */
export interface EquipmentStats {
    soak: number;
    melee: number;
    ranged: number;
    strain: number;
    force: number;
}

/** Ranks from equipped items. Those from cybernetics are apart, because they raise the maximum. */
export interface EquipmentRanks {
    characteristics: Partial<Record<CharacteristicKey, { gear: number; cybernetics: number }>>;
    skills: Record<string, { gear: number; cybernetics: number }>;
}
