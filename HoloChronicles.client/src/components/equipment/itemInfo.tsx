import { useState } from 'react';
import { Backpack, Shield, Swords } from 'lucide-react';
import { HoverTip, Section, signed, StatStrip, type StatTile } from '@/components/character/detailCard';
import { PictureBox } from '@/components/character/pictureBox';
import type { EquipmentChange, EquipmentChangeResult } from '@/domain/equipment/changes';
import type { EquipmentDefinitions } from '@/domain/equipment/definitions';
import {
    addUpMods, damageText, getArmorStats, getExtraWeapons, getHardPoints, getItemEncumbrance, getItemMods, getWeaponStats, modText, qualityText, rangeName,
    type ItemParts, type WeaponStats,
} from '@/domain/equipment/itemStats';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { ARMOR_API_KEY, GEAR_API_KEY, WEAPONS_API_KEY } from '@/pages/utils/fetcher';
import type { ItemDefinition, ItemKind, ItemMod } from '@/types/equipment';

export type ChangeEquipment = (change: EquipmentChange) => EquipmentChangeResult;

export const KIND_NAMES: Record<ItemKind, { one: string; many: string }> = {
    weapon: { one: 'weapon', many: 'Weapons' }, armor: { one: 'suit of armor', many: 'Armor' }, gear: { one: 'piece of gear', many: 'Gear' },
};

export const creditsText = (credits: number) => `${credits.toLocaleString('en')} ${Math.abs(credits) === 1 ? 'credit' : 'credits'}`;
export const rarityText = ({ rarity, restricted }: Pick<ItemDefinition, 'rarity' | 'restricted'>) => `${rarity ?? 0}${restricted ? ' (R)' : ''}`;

const PICTURES: Record<ItemKind, string> = { weapon: WEAPONS_API_KEY, armor: ARMOR_API_KEY, gear: GEAR_API_KEY };
const PLACEHOLDERS = { weapon: Swords, armor: Shield, gear: Backpack };

/** The picture of an item, or a symbol for its kind when there is none. */
export function ItemPicture({ kind, itemKey, name }: { kind: ItemKind; itemKey: string; name: string }) {
    const [failedKey, setFailedKey] = useState<string | null>(null);
    const Placeholder = PLACEHOLDERS[kind];
    const placeholder = <Placeholder className="w-12 h-12 text-black/40" aria-hidden />;
    if (!itemKey || failedKey === itemKey) return <PictureBox placeholder={placeholder} />;
    return <PictureBox picture={{ src: `${PICTURES[kind]}/${encodeURIComponent(itemKey)}/image`, alt: name, onError: () => setFailedKey(itemKey) }} />;
}

export function ItemHeader({ kind, definition, title, children }: { kind: ItemKind; definition: ItemDefinition; title: string; children?: React.ReactNode }) {
    const facts = [definition.type, `rarity ${rarityText(definition)}`, definition.price === undefined ? 'no price' : creditsText(definition.price)];
    return <header className="item-head">
        <ItemPicture kind={kind} itemKey={definition.key} name={definition.name} />
        <div className="flex-1 min-w-48 space-y-1.5">
            <h2 className="card-title">{title}</h2>
            {title !== definition.name && <p className="text-sm">{definition.name}</p>}
            <p className="text-sm hint">{facts.filter(Boolean).join(' · ')}</p>
            {children}
        </div>
    </header>;
}

/** Mods that only change a number that is shown already. */
const IN_THE_NUMBERS = new Set([
    'DAMADD', 'DAMSUB', 'DAMSET', 'DAMADDCRYS', 'DAMSUBCRYS', 'CRITSET', 'CRITSUB', 'RANGEADD', 'RANGESUB', 'RANGEREDMED', 'USERANGLT', 'SOAKSET', 'DEFSET', 'DEFADD',
    'ENCADD', 'ENCSUB', 'ENCSUB2', 'HPADD', 'HPSUB',
]);

/** What an item is and does: the same for one in the shop, one that the character has, and one that's being made. */
export function ItemStats({ kind, definition, parts, definitions, brawn, forceRating }: {
    kind: ItemKind; definition: ItemDefinition; parts: ItemParts; definitions: EquipmentDefinitions; brawn: number; forceRating: number;
}) {
    const hardPoints = getHardPoints(definition, parts, definitions);
    const mods = getItemMods(definition, parts, definitions);
    const weapon = kind === 'weapon' ? getWeaponStats(definition, parts, definitions) : null;
    const shared: StatTile[] = [
        { label: 'Encumbrance', value: getItemEncumbrance(definition, parts, definitions) },
        { label: 'Hard points', value: hardPoints.used ? `${hardPoints.total - hardPoints.used}/${hardPoints.total}` : hardPoints.total,
            note: hardPoints.used ? 'free' : undefined },
    ];
    // A bonus to soak from armor is in its soak. On other items it's worth a line.
    const effects = mods.filter(mod => !mod.key || !(IN_THE_NUMBERS.has(mod.key) || (kind === 'armor' && ['SOAKADD', 'MELEEDEFADD', 'RANGEDEFADD'].includes(mod.key))
        || (kind === 'weapon' && (definitions.descriptors.get(mod.key)?.isQuality || /^(REM|SUB)QUAL/.test(mod.key)))));
    const crystal = kind === 'gear' ? definitions.attachments.get(definition.key) : undefined;
    const extraWeapons = getExtraWeapons(definition, parts, definitions);
    return <>
        {weapon ? <>
            <StatStrip label="Weapon at a glance" columns={5} tiles={[...weaponTiles(weapon, brawn), ...shared]} />
            <WeaponLine weapon={weapon} definitions={definitions} />
        </> : <StatStrip label="Item at a glance" columns={kind === 'armor' ? 4 : 2} tiles={[
            ...(kind === 'armor' ? armorTiles(definition, parts, definitions, forceRating) : []), ...shared,
        ]} />}
        {effects.length > 0 && <Section title="What it does"><ModList mods={addUpMods(effects)} definitions={definitions} /></Section>}
        {crystal?.isCrystal && <Section title="In a lightsaber">
            <p className="text-sm hint">Takes {crystal.hp ?? 0} hard {crystal.hp === 1 ? 'point' : 'points'}. To put it in, open the lightsaber or hilt in your inventory and use "Add a crystal".</p>
            <ModList mods={crystal.baseMods ?? []} definitions={definitions} />
        </Section>}
        {extraWeapons.length > 0 && <Section title="Built-in weapon">
            {extraWeapons.map((extra, index) => <div key={index} className="space-y-1">
                <p className="text-sm font-medium">{extra.name}</p>
                <StatStrip label={extra.name} columns={3} tiles={weaponTiles(extra, brawn)} />
                <WeaponLine weapon={extra} definitions={definitions} />
            </div>)}
        </Section>}
    </>;
}

function weaponTiles(weapon: WeaponStats, brawn: number): StatTile[] {
    return [
        { label: 'Damage', value: damageText(weapon, brawn), note: weapon.addsBrawn ? `Brawn ${signed(weapon.damage ?? 0)}` : undefined },
        { label: 'Critical', value: weapon.crit ?? '—' },
        { label: 'Range', value: rangeName(weapon.range) },
    ];
}

function armorTiles(definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions, forceRating: number): StatTile[] {
    const { soak, melee, ranged } = getArmorStats(definition, parts, definitions, forceRating);
    return [
        { label: 'Soak', value: signed(soak) },
        { label: 'Defense', value: melee === ranged ? melee : `${melee}/${ranged}`, note: melee === ranged ? undefined : 'melee/ranged' },
    ];
}

/** The skill of a weapon and its qualities. */
export function WeaponLine({ weapon, definitions }: { weapon: WeaponStats; definitions: EquipmentDefinitions }) {
    return <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="font-medium">{definitions.skills.get(weapon.skillKey)?.name ?? weapon.skillKey}</span>
        {weapon.twoHanded && <span className="hint">· two hands</span>}
        {[...weapon.qualities].map(([key, count]) => {
            const text = qualityText(key, count, definitions);
            const descriptor = definitions.descriptors.get(key);
            return <HoverTip key={key} label={`About ${text}`} buttonClassName="chip chip-off" button={text}>
                <span className="font-semibold">{descriptor?.name ?? text}</span>
                {descriptor?.isActiveQuality && <span className="hint">Active: spend advantage to use it.</span>}
                {descriptor?.description && <FormattedDescription description={descriptor.description} />}
            </HoverTip>;
        })}
    </div>;
}

export function ModList({ mods, definitions }: { mods: readonly ItemMod[]; definitions: EquipmentDefinitions }) {
    return <ul className="item-lines">
        {mods.map((mod, index) => <li key={index}><FormattedDescription description={modText(mod, definitions)} /></li>)}
    </ul>;
}
