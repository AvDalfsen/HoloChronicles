import type { Career } from '@/types/career';
import type { Character, CharacterDetails, CharacteristicKey, CharacterSkill, SpecializationTalents, storedTalent } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import type { Skill } from '@/types/skill';
import type { Specialization } from '@/types/specialization';
import type { Option, SkillModifier, Species, TalentModifier } from '@/types/species';
import type { Talent } from '@/types/talent';
import { resolveCareerSkillKeys } from './careerSkills';
import { creationRating, getCharacteristicKey, getTalentBonus, recalculateTotalCharacteristic } from './derivedStats';
import { getExperienceSummary } from './experience';
import { getCharacterSpecies, getSelectedOptions, getSpeciesChoices, getSpeciesTalents, getSubSpeciesKey } from './species';
import { getOwnedSpecializationKeys, getStartingSpecializationKey } from './specializationSelections';

// The character files of OggDude's character generator (XML). The app doesn't support everything in them yet, such as
// gear, vehicles and force powers. So an import keeps the whole file, and an export writes the character over that file.
// What OggDude has no place for goes in an element of our own, which his generator leaves alone.

/** The game data that a file needs, because OggDude also stores what isn't bought. */
export interface OggDudeDefinitions {
    species: readonly Species[];
    careers: readonly Career[];
    specializations: readonly Specialization[];
    skills: readonly Skill[];
    talents: readonly Talent[];
}

const OUR_ELEMENT = 'HoloChronicles';
const CHARACTERISTICS = [
    ['BR', 'Brawn'], ['AG', 'Agility'], ['INT', 'Intellect'], ['CUN', 'Cunning'], ['WIL', 'Willpower'], ['PR', 'Presence'],
] as const;
/** Our names of the details, and OggDude's. */
const DETAILS: [keyof CharacterDetails, string][] = [
    ['playerName', 'PlayerName'], ['campaign', 'Campaign'], ['gender', 'Gender'], ['age', 'Age'], ['height', 'Height'], ['build', 'Build'],
    ['hair', 'Hair'], ['eyes', 'Eyes'], ['otherFeatures', 'OtherFeatures'],
];
/** The background that OggDude gives a new character. His generator can't open a character without one. */
const BACKGROUND = [['Class', 'ClassKey', 'LOW'], ['Hook', 'HookKey', 'OPP'], ['Attitude', 'AttitudeKey', 'ANCIENTRELIGION']] as const;
/** An empty character, with the parts in the order in which OggDude writes them. */
const EMPTY_FILE = `<Character xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">${[
    'LastChanged', 'NotPersisted', 'FileName', 'Name', 'Key', 'Description', 'Characteristics', 'Motivations', 'Specializations', 'ForcePowers',
    'SigAbilities', 'Skills', 'ObOptions', 'Obligations', 'DutOptions', 'Duties', 'Experience', 'Attributes', 'Species', 'Career', 'Class', 'Hook',
    'Attitude', 'Weapons', 'Armor', 'Gear', 'Vehicles', 'NPCs', 'SummaryPriorities', 'Story', 'Credits', 'Morality', 'Grants', 'Rigger',
    'Schematics', 'Rewards', 'UseGrants', 'Portrait', 'AutoRecalc',
].map(name => `<${name} />`).join('')}</Character>`;

// Reading. Everything can be missing: OggDude leaves out zeros, false and empty text.

const child = (parent: Element | undefined, name: string) => parent && Array.from(parent.children).find(item => item.tagName === name);
const find = (parent: Element | undefined, ...path: string[]) => path.reduce(child, parent);
const readText = (parent: Element | undefined, ...path: string[]) => find(parent, ...path)?.textContent ?? '';
/** Not a number when the file is damaged there, which readCharacter then refuses. */
const readNumber = (parent: Element | undefined, ...path: string[]) => Number(readText(parent, ...path));
const readFlag = (parent: Element | undefined, name: string) => readText(parent, name).trim() === 'true';
const listOf = (parent: Element | undefined, ...path: string[]) => Array.from(find(parent, ...path)?.children ?? []);
const readKeys = (parent: Element | undefined, ...path: string[]) => listOf(parent, ...path).map(item => item.textContent ?? '');
const readSum = (parent: Element | undefined, ...path: string[]) => listOf(parent, ...path).reduce((sum, item) => sum + Number(item.textContent), 0);

function parse(xml: string): Element | null {
    const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
    return root.tagName === 'Character' && child(root, 'Characteristics') ? root : null;
}

export interface OggDudeFile {
    /** As it is in the file, so still to be checked with readCharacter. */
    character: Character;
    /** The picture as base64, or empty. */
    portrait: string;
    /** The file without the portrait, for writeOggDudeFile. */
    rest: string;
}

/** Null when it isn't a character file of OggDude's. */
export function readOggDudeFile(xml: string, talents: readonly Talent[]): OggDudeFile | null {
    const root = parse(xml);
    if (!root) return null;
    const description = child(root, 'Description');
    const details = Object.fromEntries(DETAILS.map(([key, name]) => [key, readText(description, name)]).filter(([, value]) => value));
    const base = createDefaultCharacter(readText(description, 'CharName'));
    const specializations = listOf(root, 'Specializations');
    const startingKey = readText(root, 'Career', 'StartingSpecKey');
    const owned = specializations.map(item => readText(item, 'Key')).filter(key => key !== startingKey);
    const nonCareer = specializations.filter(item => !readFlag(item, 'isCareerSpec')).map(item => readText(item, 'Key')).filter(key => key !== startingKey);
    const ours = child(root, OUR_ELEMENT);
    const character: Character = {
        ...base,
        description: readText(ours, 'ShortDescription') || undefined,
        details: Object.keys(details).length ? details : undefined,
        species: readText(root, 'Species', 'SpeciesKey'),
        speciesChoices: {
            subSpeciesKey: readText(root, 'Species', 'SubSpeciesKey') || undefined,
            options: listOf(root, 'Species', 'SelectedOptions').map(item => ({ choiceKey: readText(item, 'ChoiceKey'), optionKey: readText(item, 'OptionKey') })),
            nonCareerSkills: readKeys(root, 'Species', 'NonCareerSkills'),
            optionSkills: readKeys(root, 'Species', 'OptionSkills'),
        },
        experience: {
            experienceRanks: {
                startingRanks: readNumber(root, 'Experience', 'ExperienceRanks', 'StartingRanks'),
                purchasedRanks: readNumber(root, 'Experience', 'ExperienceRanks', 'PurchasedRanks'),
                speciesRanks: readNumber(root, 'Experience', 'ExperienceRanks', 'SpeciesRanks'),
            },
            usedExperience: readNumber(root, 'Experience', 'UsedExperience'),
        },
        unlimitedExperience: readFlag(ours, 'UnlimitedExperience') || undefined,
        career: readText(root, 'Career', 'CareerKey'),
        // The first one is always the starting specialization, or empty without one.
        specializations: startingKey || owned.length ? [startingKey, ...owned] : [],
        nonCareerSpecializations: nonCareer.length ? nonCareer : undefined,
        skills: listOf(root, 'Skills').map(item => readSkill(item, root)),
        talents: readTalents(specializations, talents),
        wounds: { threshold: readSum(root, 'Attributes', 'WoundThreshold'), current: readNumber(ours, 'CurrentWounds') },
        strain: { threshold: readSum(root, 'Attributes', 'StrainThreshold'), current: readNumber(ours, 'CurrentStrain') },
        soak: readSum(root, 'Attributes', 'SoakValue'),
        defense: { melee: readSum(root, 'Attributes', 'DefenseMelee'), ranged: readSum(root, 'Attributes', 'DefenseRanged') },
        forceRating: readSum(root, 'Attributes', 'ForceRating'),
        credits: readNumber(root, 'Credits'),
        background: readText(root, 'Story'),
    };
    for (const item of listOf(root, 'Characteristics')) {
        const key = getCharacteristicKey(readText(item, 'Key'));
        if (!key) continue;
        const rank = (name: string) => readNumber(item, 'Rank', name);
        character.characteristics[key] = {
            total: 0, species: rank('SpeciesRanks'), bought: rank('PurchasedRanks'), gear: rank('AttachRanks') + rank('ItemRanks'), cybernetics: rank('CyberRanks'),
        };
        character.characteristics[key].total = recalculateTotalCharacteristic(character, key);
    }
    character.xp = getExperienceSummary(character).available;

    const portrait = readText(root, 'Portrait').replace(/\s/g, '');
    if (portrait) child(root, 'Portrait')!.textContent = '';
    return { character, portrait, rest: serialize(root) };
}

function readSkill(item: Element, root: Element): CharacterSkill {
    const key = readText(item, 'Key');
    const ranks = child(item, 'Rank');
    // OggDude adds the picks of the career and the starting specialization together, and lists what was picked where.
    const free = readNumber(ranks, 'CareerRanks');
    const specializationRanks = readKeys(root, 'Career', 'CareerSpecSkills').includes(key) && free > 0 ? 1 : 0;
    const rank = {
        speciesRanks: readNumber(ranks, 'SpeciesRanks'), careerRanks: free - specializationRanks, specializationRanks,
        purchasedRanks: readNumber(ranks, 'PurchasedRanks'), nonCareerRanks: readNumber(ranks, 'NonCareerRanks'), cyberRanks: readNumber(ranks, 'CyberRanks'),
        // The app can't change these, so an export leaves them as they are in the file.
        talentRanks: readNumber(ranks, 'TalentRanks'), grantedRanks: readNumber(ranks, 'GrantRanks') + readNumber(ranks, 'RewardRanks'),
        gearRanks: readNumber(ranks, 'AttachRanks') + readNumber(ranks, 'ItemRanks'),
    };
    const charKeyOverride = readText(item, 'CharKeyOverride');
    return {
        key,
        rank: Object.fromEntries(Object.entries(rank).filter(([, value]) => value !== 0)),
        ...(readFlag(item, 'isCareer') && { isCareer: true }),
        ...(charKeyOverride && { charKeyOverride }),
    };
}

/** The bought talents. A second copy of a talent without ranks is free, as in OggDude. */
function readTalents(specializations: Element[], definitions: readonly Talent[]): SpecializationTalents[] {
    const unranked = new Set(definitions.filter(talent => !talent.ranked).map(talent => talent.key));
    const seen = new Set<string>();
    return specializations.map(specialization => ({
        specializationKey: readText(specialization, 'Key'),
        talents: listOf(specialization, 'Talents').filter(item => readFlag(item, 'Purchased')).map((item): storedTalent => {
            const key = readText(item, 'Key');
            const free = unranked.has(key) && seen.has(key);
            seen.add(key);
            const bonuses = listOf(item, 'BonusChars').flatMap(bonus => {
                const characteristic = getCharacteristicKey(readText(bonus, 'CharKey'));
                return characteristic ? [{ characteristic, ranks: readNumber(bonus, 'Bonus') }] : [];
            });
            return { key, col: readNumber(item, 'Col'), row: readNumber(item, 'Row'), ...(free && { free }), ...(bonuses.length && { bonuses }) };
        }),
    })).filter(sheet => sheet.talents.length > 0);
}

// Writing. As in OggDude's own files, zeros, false and empty text are left out.

/** Characters that XML can't hold, which a player could still paste into a text field. */
const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
type Content = string | number | boolean | undefined;

function add(parent: Element, name: string): Element {
    return parent.appendChild(parent.ownerDocument.createElementNS(null, name));
}
const ensure = (parent: Element, ...path: string[]) => path.reduce((element, name) => child(element, name) ?? add(element, name), parent);

function write(parent: Element, name: string, content: Content) {
    if (!content) child(parent, name)?.remove();
    else ensure(parent, name).textContent = String(content).replace(NOT_IN_XML, '');
}
function writeAll(parent: Element, contents: Record<string, Content>): Element {
    for (const [name, content] of Object.entries(contents)) write(parent, name, content);
    return parent;
}
function writeKeys(parent: Element, name: string, keys: readonly string[]) {
    const list = ensure(parent, name);
    // The order says nothing, so what is already there keeps its place.
    for (const item of Array.from(list.children)) if (!keys.includes(item.textContent ?? '')) item.remove();
    const present = readKeys(parent, name);
    for (const key of keys) if (!present.includes(key)) add(list, 'Key').textContent = key;
}
/** The item of a list with this key, added when it isn't there. */
function ensureItem(list: Element, name: string, key: string): Element {
    return Array.from(list.children).find(item => readText(item, 'Key') === key) ?? writeAll(add(list, name), { Key: key });
}
const serialize = (root: Element) => '<?xml version="1.0"?>\n' + new XMLSerializer().serializeToString(root);

/**
 * Write a character as OggDude's generator does. `imported` is the file that it was imported from: everything that the
 * app doesn't support stays as it is in there. `portrait` is a PNG or JPEG as base64, or empty.
 */
export function writeOggDudeFile(character: Character, definitions: OggDudeDefinitions, { imported, portrait = '', fileName, key }: {
    imported?: string; portrait?: string; fileName: string; key: string;
}): string {
    const root = (imported && parse(imported)) || new DOMParser().parseFromString(EMPTY_FILE, 'text/xml').documentElement;
    const isNew = !readText(root, 'Key');
    if (isNew) {
        writeAll(root, { NotPersisted: 'false', UseGrants: 'false', Key: key, FileName: fileName });
        for (const [name, field, value] of BACKGROUND) write(ensure(root, name), field, value);
    }
    // OggDude then works out the derived values again.
    writeAll(root, { LastChanged: new Date().toISOString(), AutoRecalc: 'true' });
    ensure(root, 'Portrait').textContent = portrait;

    const details = character.details ?? {};
    const description = ensure(root, 'Description');
    writeAll(description, { CharName: character.name, ...Object.fromEntries(DETAILS.map(([key, name]) => [name, details[key]])) });
    const gender = details.gender?.trim().toLowerCase();
    if (gender === 'male' || gender === 'female') write(description, 'GenderValue', gender === 'male' ? 'cdgMale' : 'cdgFemale');

    const characteristics = ensure(root, 'Characteristics');
    for (const [oggDudeKey, name] of CHARACTERISTICS) {
        const characteristicKey = getCharacteristicKey(oggDudeKey)!;
        const value = character.characteristics[characteristicKey];
        const item = ensureItem(characteristics, 'CharCharacteristic', oggDudeKey);
        write(item, 'Name', name);
        const rank = ensure(item, 'Rank');
        const gear = value.gear - readNumber(rank, 'ItemRanks');
        writeAll(rank, { SpeciesRanks: value.species, PurchasedRanks: value.bought, AttachRanks: gear, CyberRanks: value.cybernetics,
            TalentRanks: getTalentBonus(character, characteristicKey) });
    }

    writeSpecies(root, character, definitions);
    writeSpecializations(root, character, definitions);
    writeSkills(root, character, definitions);
    writeAttributes(root, character, definitions);
    writeAll(ensure(root, 'Experience', 'ExperienceRanks'), {
        StartingRanks: character.experience.experienceRanks.startingRanks, SpeciesRanks: character.experience.experienceRanks.speciesRanks,
        PurchasedRanks: character.experience.experienceRanks.purchasedRanks,
    });
    // These are always there in OggDude's files, also when they're zero or empty.
    ensure(root, 'Experience', 'UsedExperience').textContent = String(character.experience.usedExperience);
    ensure(root, 'Credits').textContent = String(character.credits);
    ensure(root, 'Story').textContent = character.background.replace(NOT_IN_XML, '');
    if (!find(root, 'Morality', 'MoralityValue')) write(ensure(root, 'Morality'), 'MoralityValue', 50);

    writeAll(ensure(root, OUR_ELEMENT), {
        ShortDescription: character.description, CurrentWounds: character.wounds.current, CurrentStrain: character.strain.current,
        UnlimitedExperience: character.unlimitedExperience,
    });
    // OggDude makes a picture of every portrait, also those of vehicles, and refuses the whole file when one is empty.
    for (const picture of Array.from(root.getElementsByTagName('Portrait'))) if (!picture.textContent?.trim()) picture.remove();
    return serialize(root);
}

function writeSpecies(root: Element, character: Character, definitions: OggDudeDefinitions) {
    const element = ensure(root, 'Species');
    const choices = getSpeciesChoices(character);
    const species = getCharacterSpecies(character, definitions.species);
    const isSame = readText(element, 'SpeciesKey') === character.species;
    const definition = definitions.species.find(item => item.key === character.species);
    const subSpeciesKey = (definition && getSubSpeciesKey(definition, choices)) ?? choices.subSpeciesKey;
    write(element, 'SpeciesKey', character.species);
    ensure(element, 'SubSpeciesKey').textContent = subSpeciesKey ?? '';
    const picks = species ? getSelectedOptions(species, choices) : [];
    const options = ensure(element, 'SelectedOptions');
    const written = listOf(element, 'SelectedOptions').map(item => readText(item, 'OptionKey'));
    // What the options give is only copied again when they changed.
    if (species && !(isSame && picks.length === written.length && picks.every(({ option }) => written.includes(option.key ?? '')))) {
        options.replaceChildren();
        for (const { choice, option } of picks) {
            const item = writeAll(add(options, 'CharOption'), { ChoiceKey: choice.key, OptionKey: option.key });
            writeOption(item, option);
        }
        element.querySelector(':scope > SpeciesTalents')?.remove();
        const talents = getSpeciesTalents(species, choices);
        if (talents.length) {
            const list = ensure(element, 'SpeciesTalents');
            for (const talent of talents) writeAll(add(list, 'CharTalent'), { Key: talent.key, Purchased: true, Ranks: talent.ranks });
        }
    }
    for (const [name, keys] of [['NonCareerSkills', choices.nonCareerSkills], ['OptionSkills', choices.optionSkills]] as const) {
        if (keys.length) writeKeys(element, name, keys);
        else child(element, name)?.remove();
    }
}

function writeOption(element: Element, option: Option) {
    const modifier = ({ key, skillType, rankStart, rankAdd, rankLimit, isCareer }: SkillModifier & TalentModifier) =>
        ({ Key: key, SkillType: skillType, RankStart: rankStart, RankAdd: rankAdd, RankLimit: rankLimit, isCareer });
    const writeList = <T>(name: string, itemName: string, items: readonly T[] | undefined, fill: (item: Element, value: T) => void) => {
        if (!items?.length) return;
        const list = add(element, name);
        for (const value of items) fill(add(list, itemName), value);
    };
    writeList('SkillModifiers', 'SkillModifier', option.skillModifiers, (item, value) => writeAll(item, modifier(value)));
    writeList('TalentModifiers', 'TalentModifier', option.talentModifiers, (item, value) => writeAll(item, modifier(value)));
    writeList('StartingSkillTraining', 'SkillTraining', option.startingSkillTraining, (item, value) => {
        write(item, 'SkillCount', value.skillCount);
        const { career, specialization, nonCareer, fromSkillType, skillType } = value.requirement ?? {};
        writeAll(ensure(item, 'Requirement'), { Career: career, Specialization: specialization, NonCareer: nonCareer, FromSkillType: fromSkillType, SkillType: skillType });
    });
    if (option.experience) write(add(element, 'StartingAttribs'), 'Experience', option.experience);
}

function writeSpecializations(root: Element, character: Character, { specializations }: OggDudeDefinitions) {
    const startingKey = getStartingSpecializationKey(character);
    const owned = getOwnedSpecializationKeys(character);
    const career = ensure(root, 'Career');
    writeAll(career, { CareerKey: character.career, StartingSpecKey: startingKey ?? '' });
    writeKeys(career, 'CareerSkills', pickedSkills(character, 'careerRanks'));
    writeKeys(career, 'CareerSpecSkills', pickedSkills(character, 'specializationRanks'));

    const list = ensure(root, 'Specializations');
    for (const item of Array.from(list.children)) if (!owned.includes(readText(item, 'Key'))) item.remove();
    for (const key of owned) {
        const definition = specializations.find(item => item.key === key);
        const item = ensureItem(list, 'CharSpecialization', key);
        writeAll(item, {
            ...(!child(item, 'Name') && { Name: definition?.name }), isStartingSpec: key === startingKey,
            isCareerSpec: key === startingKey || !character.nonCareerSpecializations?.includes(key),
        });
        const bought = character.talents.find(sheet => sheet.specializationKey === key)?.talents ?? [];
        const talents = ensure(item, 'Talents');
        const at = (row: number, col: number) => Array.from(talents.children).find(talent => readNumber(talent, 'Row') === row && readNumber(talent, 'Col') === col);
        const place = (talentKey: string, row: number, col: number) => {
            if (at(row, col)) return;
            const talent = writeAll(add(talents, 'CharTalent'), { Key: talentKey });
            // OggDude writes these also when they're zero.
            add(talent, 'Col').textContent = String(col);
            add(talent, 'Row').textContent = String(row);
        };
        // OggDude lists every talent of the tree, and marks the ones that are bought.
        definition?.talentRows.forEach((row, rowIndex) => row.talents.forEach((talentKey, col) => { if (talentKey) place(talentKey, rowIndex, col); }));
        for (const { key: talentKey, row, col } of bought) place(talentKey, row, col);
        for (const talent of Array.from(talents.children)) {
            const isBought = bought.some(({ row, col }) => at(row, col) === talent);
            write(talent, 'Purchased', isBought);
            if (!isBought) child(talent, 'BonusChars')?.remove();
        }
        ensure(item, 'AddlCareerSkills');
    }
}

const pickedSkills = (character: Character, field: 'careerRanks' | 'specializationRanks') =>
    character.skills.filter(skill => skill.rank[field]).map(skill => skill.key);

function writeSkills(root: Element, character: Character, definitions: OggDudeDefinitions) {
    const list = ensure(root, 'Skills');
    const membership = resolveCareerSkillKeys(character, definitions);
    const saved = new Map(character.skills.map(skill => [skill.key, skill]));
    // OggDude lists every skill, also those without ranks.
    for (const key of new Set([...definitions.skills.map(skill => skill.key), ...saved.keys()])) {
        const skill = saved.get(key);
        const { speciesRanks, careerRanks = 0, specializationRanks = 0, purchasedRanks, nonCareerRanks, cyberRanks } = skill?.rank ?? {};
        const item = ensureItem(list, 'CharSkill', key);
        writeAll(ensure(item, 'Rank'), { SpeciesRanks: speciesRanks, CareerRanks: careerRanks + specializationRanks,
            PurchasedRanks: purchasedRanks, NonCareerRanks: nonCareerRanks, CyberRanks: cyberRanks });
        // A character can have career skills that the game data doesn't explain, such as from an option of the generator.
        writeAll(item, { isCareer: skill?.isCareer || (membership.ok && membership.keys.has(key)), CharKeyOverride: skill?.charKeyOverride });
    }
}

function writeAttributes(root: Element, character: Character, definitions: OggDudeDefinitions) {
    const attributes = ensure(root, 'Attributes');
    const species = getCharacterSpecies(character, definitions.species)?.startingAttrs;
    const write = (name: string, characteristic: CharacteristicKey, speciesRanks: number | undefined) => {
        const element = writeAll(ensure(attributes, name), { StartingRanks: creationRating(character, characteristic) });
        if (species) writeAll(element, { SpeciesRanks: speciesRanks });
    };
    write('SoakValue', 'brawn', species?.soakValue);
    write('WoundThreshold', 'brawn', species?.woundThreshold);
    write('StrainThreshold', 'willpower', species?.strainThreshold);
    ensure(attributes, 'DefenseRanged');
    ensure(attributes, 'DefenseMelee');
    // OggDude counts the rating of a career or specialization as TalentRanks too.
    const forceRating = ensure(attributes, 'ForceRating');
    const change = character.forceRating - readSum(attributes, 'ForceRating');
    if (change) writeAll(forceRating, { TalentRanks: Math.max(0, readNumber(forceRating, 'TalentRanks') + change) });
}
