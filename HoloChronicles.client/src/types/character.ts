import type { EquipmentStats, OwnedItem, Schematic } from './equipment';

export interface Character {
    name: string;
    /** A few words by the player, shown in the list of characters. */
    description?: string;
    details?: CharacterDetails;
    /** The id of the portrait, which is stored apart from the character (see portraitStorage.ts). */
    portrait?: string;
    /** The id of the OggDude file that it was imported from, which is stored apart from it too (see oggDudeStorage.ts). */
    oggDudeFile?: string;
    species: string;
    /** Choices made for the species (OggDude's CharSpecies). Missing means the defaults. */
    speciesChoices?: SpeciesChoices;
    experience: {
        experienceRanks: {
            /** Starting XP besides the species XP, from Obligation or Duty (OggDude's StartingRanks). */
            startingRanks: number
            /** XP earned in play (OggDude's PurchasedRanks). */
            purchasedRanks: number
            speciesRanks: number
        }
        usedExperience: number
    }
    /** The player may spend more XP than the character has, to try out a build. */
    unlimitedExperience?: boolean;
    /** Legacy cached available XP. Read domain getExperienceSummary for balances. */
    xp: number;
    career: string;
    specializations: string[];
    /** Paid specializations bought out of career, which cost 10 XP more (OggDude's isCareerSpec = false).
     * The surcharge is fixed at purchase; a later career change does not reprice it. */
    nonCareerSpecializations?: string[];
    characteristics: {
        brawn: CharacteristicValue;
        agility: CharacteristicValue;
        intellect: CharacteristicValue;
        cunning: CharacteristicValue;
        willpower: CharacteristicValue;
        presence: CharacteristicValue;
    };
    skills: CharacterSkill[];
    talents: SpecializationTalents[];
    wounds: {
        threshold: number;
        current: number;
    };
    strain: {
        threshold: number;
        current: number;
    };
    soak: number;
    defense: {
        melee: number;
        ranged: number;
    };
    forceRating: number;
    equipment: OwnedItem[];
    /** What the equipped items add to the values above. Missing means nothing. */
    equipmentStats?: EquipmentStats;
    /** For crafting. */
    schematics?: Schematic[];
    credits: number;
    /** The biography (OggDude's Story). */
    background: string;
    motivations: string[];
}

/** What the player fills in about the character, all free text (OggDude's Description). */
export interface CharacterDetails {
    playerName?: string;
    campaign?: string;
    gender?: string;
    age?: string;
    height?: string;
    build?: string;
    hair?: string;
    eyes?: string;
    otherFeatures?: string;
}

export interface CharacteristicValue {
    total: number;
    species: number;
    bought: number;
    gear: number;
    cybernetics: number;
}

export interface SpeciesChoices {
    /** OggDude's SubSpeciesKey. */
    subSpeciesKey?: string;
    /** OggDude's SelectedOptions: the option picked for each option choice. A choice without an entry uses its first option. */
    options: { choiceKey: string; optionKey: string }[];
    /** OggDude's NonCareerSkills: free ranks in non-career skills, such as a Human's two. */
    nonCareerSkills: string[];
    /** OggDude's OptionSkills: free ranks picked from a skill type. */
    optionSkills: string[];
}

export type CharacteristicKey = keyof Character['characteristics'];

export interface CharacterSkill {
    key: string;
    rank: {
        speciesRanks?: number;
        careerRanks?: number;
        specializationRanks?: number;
        purchasedRanks?: number;
        /** How many purchased ranks carry the non-career surcharge (OggDude's NonCareerRanks). */
        nonCareerRanks?: number;
        cyberRanks?: number;
        /** Ranks from talents, only read from an OggDude file for now. */
        talentRanks?: number;
        /** Ranks from the GM or a reward, only read from an OggDude file for now. */
        grantedRanks?: number;
        /** Ranks from items and attachments. They don't count for prices. */
        gearRanks?: number;
    };
    /** Legacy display cache; purchase eligibility uses resolved career/specialization grants. */
    isCareer?: boolean;
    charKeyOverride?: string;
}

export interface SpecializationTalents {
    specializationKey: string;
    talents: storedTalent[];
}

export interface storedTalent {
    key: string;
    col: number;
    row: number;
    /** A free occurrence, such as an imported copy of a non-ranked talent. */
    free?: boolean;
    /** Ranks in characteristics that the player picked with it, as for Dedication (OggDude's BonusChars). */
    bonuses?: { characteristic: CharacteristicKey; ranks: number }[];
}
