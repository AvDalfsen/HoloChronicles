import { createEquipmentDefinitions } from '@/domain/equipment/definitions';
import type { Skill } from '@/types/skill';

const skill = (key: string, name: string, charKey: string, typeValue: string): Skill => ({ key, name, charKey, description: '', typeValue, sources: [] });
const CORE = ['Edge of the Empire Core Rulebook - p. 160'];

/** A small part of the game data with one of everything that the rules treat differently. */
export const equipmentLists = {
    weapons: [
        { key: 'PISTOL', name: 'Blaster Pistol', type: 'Energy Weapon', sources: CORE, skillKey: 'RANGLT', damage: 6, crit: 3, rangeValue: 'wrMedium',
            price: 400, rarity: 4, encumbrance: 1, hp: 3, qualities: [{ key: 'STUNSETTING' }], categories: ['Blaster'] },
        { key: 'CLUB', name: 'Club', type: 'Melee', sources: CORE, skillKey: 'MELEE', damageAdd: 2, crit: 5, rangeValue: 'wrEngaged', price: 25, encumbrance: 2,
            qualities: [{ key: 'CUMBERSOME', count: 4 }] },
        { key: 'FANBLADE', name: 'Fan Blade', type: 'Melee', sources: ['Unofficial Species Menagerie'], skillKey: 'MELEE', damageAdd: 1, crit: 3, rangeValue: 'wrEngaged' },
        { key: 'CANNON', name: 'Ship Cannon', type: 'Vehicle', skillKey: 'GUNN', damage: 6 },
    ],
    armor: [
        { key: 'PADDED', name: 'Padded Armor', sources: CORE, soak: 2, price: 500, rarity: 1, encumbrance: 3 },
        { key: 'LAMINATE', name: 'Laminate', sources: CORE, soak: 2, defense: 1, price: 2500, rarity: 5, encumbrance: 4, hp: 3, restricted: true },
        { key: 'DEFLECTOR', name: 'Deflector Shield', sources: CORE, defense: 2, price: 20000 },
    ],
    gear: [
        { key: 'BACKPACK', name: 'Backpack', type: 'Carrying/Storage', sources: CORE, price: 50, baseMods: [{ key: 'ENCTADD', count: 4 }] },
        { key: 'MODPACK', name: 'Modular Backpack', type: 'Carrying/Storage', sources: ['Unofficial Species Menagerie'], price: 75, baseMods: [{ key: 'ENCTADD', count: 3 }] },
        { key: 'LEGS', name: 'Cybernetic Legs', type: 'Cybernetics', sources: CORE, price: 10000, baseMods: [{ key: 'BR', count: 1 }, { key: 'ATHL', count: 1 }] },
        { key: 'SLOTS', name: 'Implant Housing', type: 'Cybernetics', sources: ['Unofficial Species Menagerie'], baseMods: [{ key: 'CYBERADD', count: 2 }, { key: 'CYBERNONE', count: 1 }] },
        { key: 'GLOVES', name: 'Climbing Gloves', type: 'Survival', sources: CORE, price: 100, baseMods: [{ key: 'ATHL', count: 1 }] },
    ],
    attachments: [
        { key: 'MODULE', name: 'Actuating Module', type: 'Weapon', skillLimit: ['RANGLT'], price: 500, hp: 1, baseMods: [{ key: 'DAMADD', count: 1 }, { key: 'SETBACKADD', count: 1 }],
            addedMods: [{ key: 'DAMADD', count: 2 }, { key: 'PIERCE', count: 1 }] },
        { key: 'BIG', name: 'Big Barrel', type: 'Weapon', skillLimit: ['RANGLT'], price: 100, hp: 3 },
        { key: 'CRYSTAL', name: 'Ilum Crystal', type: 'Weapon', isCrystal: true, sources: CORE, categoryLimit: ['Lightsaber'], price: 9000, hp: 2,
            baseMods: [{ key: 'DAMSET', count: 6 }, { key: 'CRITSET', count: 2 }, { key: 'BREACH', count: 1 }] },
        // Without a price or a limit, as in the real data.
        { key: 'CRACKED', name: 'Cracked Crystal', type: 'Weapon', isCrystal: true, sources: CORE, hp: 2, baseMods: [{ key: 'DAMSET', count: 7 }] },
        { key: 'PLATING', name: 'Extra Plating', type: 'Armor', price: 100, hp: 1, baseMods: [{ key: 'SOAKADD', count: 1 }] },
        { key: 'POUCH', name: 'Accessory Pouch', type: 'Gear', itemLimit: ['MODPACK'], price: 15, useModPrice: true, modPrice: 15,
            baseMods: [{ key: 'ENCTADD', count: 1 }], addedMods: [{ key: 'ENCTADD', count: 2 }] },
        { key: 'HIDDEN', name: 'Hidden Compartment', type: 'Gear', price: 50 },
        { key: 'MOUNTING', name: 'Weapon Mounting', type: 'Armor', price: 3000, hp: 2, baseMods: [{ key: 'MOUNT3', count: 1 }] },
    ],
    descriptors: [
        { key: 'STUNSETTING', name: 'Stun Setting Quality', qualDesc: 'Stun Setting', isQuality: true, isBoolean: true },
        { key: 'CUMBERSOME', name: 'Cumbersome Quality', qualDesc: 'Cumbersome {0}', isQuality: true },
        { key: 'PIERCE', name: 'Pierce Quality', qualDesc: 'Pierce {0}', isQuality: true },
        { key: 'BREACH', name: 'Breach Quality', qualDesc: 'Breach {0}', isQuality: true },
        { key: 'DAMADD', name: 'Damage', modDesc: 'Damage +{0}' }, { key: 'SETBACKADD', name: 'Setback', modDesc: 'Add {0} [SETBACK] to attacks' }, { key: 'SOAKADD', name: 'Soak', modDesc: 'Soak +{0}' },
        { key: 'MOUNT3', name: 'Weapon mount', modDesc: 'Mount {0} weapon up to encumbrance 3' },
        { key: 'ENCTADD', name: 'Encumbrance threshold', modDesc: 'Encumbrance threshold +{0}' },
        { key: 'DAMSET', name: 'Base damage', modDesc: 'Base damage {0}' }, { key: 'CRITSET', name: 'Base critical', modDesc: 'Base critical {0}' },
    ],
    templates: [
        { key: 'HILT', name: 'Standard Hilt', tempType: 'ctLightsaber', checkSkills: ['MECH'], checkDifficulties: [2], timeHours: 6, materialCost: 100, materialRarity: 4,
            weaponProfile: { type: 'Lightsaber', skillKey: 'LTSABER', noMelee: true, rangeValue: 'wrEngaged', encumbrance: 1, hp: 5, categories: ['Lightsaber', 'Lightsaber Hilt'] } },
        { key: 'TOOL', name: 'Simple Tool', tempType: 'ctGadget', checkSkills: ['MECH'], checkDifficulties: [1], timeHours: 2, materialCost: 50,
            templateSkill: { typeValue: 'stGeneral' }, gearProfile: { type: 'Tools', encumbrance: 2, baseMods: [{ miscDesc: 'Counts as tools for {0} checks.' }] } },
    ],
    improvements: [
        { key: 'CUSTOM', name: 'Customizable', tempType: 'ctLightsaber', costAdvThr: 3, costTriDes: 1, selectCount: 1, hpChange: 1, affectsCost: true, description: 'Increase hard points by 1.' },
        { key: 'HEAVY', name: 'Heavy', tempType: 'ctLightsaber', costAdvThr: -1, costTriDes: -1, encumbranceChange: 1, affectsCost: true, description: 'Increase encumbrance by 1.' },
        { key: 'LIGHT', name: 'Lightweight', tempType: 'ctGadget', costAdvThr: 1, costTriDes: 1, encumbranceChange: -1, affectsCost: true, description: 'Reduce encumbrance by {0}, to a minimum of 1.' },
        { key: 'SCHEMATIC', name: 'Schematic', tempType: 'ctGadget', costAdvThr: 4, costTriDes: 1, schematic: true, description: 'The next one is easier.' },
        { key: 'TWICE', name: 'Two for one', tempType: 'ctGadget', costTriDes: 2, duplicateItem: 1, description: 'Make another one.' },
        { key: 'CHEAP', name: 'Efficient Construction', tempType: 'ctGadget', costAdvThr: 3, costTriDes: 1, selectCount: 1, materialCostDiscount: 50, description: 'Keep half the supplies.' },
        { key: 'SPECIAL', name: 'Specialist', tempType: 'ctGadget', costAdvThr: 2, tool: { skillList: ['ATHL', 'MECH'] }, affectsCost: true, description: 'Add [BO] to one skill.' },
    ],
    skills: [
        skill('ATHL', 'Athletics', 'BR', 'stGeneral'), skill('MECH', 'Mechanics', 'INT', 'stGeneral'), skill('RANGLT', 'Ranged - Light', 'AG', 'stCombat'),
        skill('MELEE', 'Melee', 'BR', 'stCombat'), skill('LTSABER', 'Lightsaber', 'BR', 'stCombat'),
    ],
    talents: [],
};

export const equipmentDefinitions = createEquipmentDefinitions(equipmentLists);
