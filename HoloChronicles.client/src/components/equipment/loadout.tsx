import type { ReactNode } from 'react';
import { Section, StatStrip } from '@/components/character/detailCard';
import { Button } from '@/components/ui/button';
import { getAttackPool } from '@/domain/equipment/attack';
import { getItemDefinition, getItemName, type EquipmentDefinitions } from '@/domain/equipment/definitions';
import { damageText, getArmorStats, getItemMods, getWeaponStats, rangeName } from '@/domain/equipment/itemStats';
import { getImplants, getWeaponMounts, groupInventory, type InventoryGroup } from '@/domain/equipment/loadout';
import { getEncumbrance } from '@/domain/equipment/totals';
import type { Character } from '@/types/character';
import type { ItemDefinition, ItemKind, OwnedItem } from '@/types/equipment';
import type { Species } from '@/types/species';
import { AttackDice } from './attackDice';
import { ModList, WeaponLine } from './itemInfo';

/** The character with everything that's in use: what they fight with, what protects them and what else helps. */
export function Loadout({ definitions, character, species, onSelect, onBrowse }: {
    definitions: EquipmentDefinitions; character: Character; species?: Species;
    onSelect: (id: string) => void; onBrowse: (kind: ItemKind) => void;
}) {
    const groups = groupInventory(character.equipment, definitions);
    const inUse = (key: InventoryGroup['key']) => (groups.find(group => group.key === key)?.items ?? []).flatMap(item => {
        const definition = getItemDefinition(item, definitions);
        return definition ? [{ item, definition, mods: getItemMods(definition, item, definitions) }] : [];
    });
    const { carried, threshold } = getEncumbrance(character, definitions, species);
    const implants = getImplants(character, definitions, species);
    const weapons = inUse('weapons'), armor = inUse('armor');
    const mounts = getWeaponMounts(character, definitions);
    const { melee, ranged } = character.defense;
    const over = carried - threshold;
    const row = (item: OwnedItem, definition: ItemDefinition, facts: string, more?: ReactNode) => <li key={item.id} className="loadout-item">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <Button variant="link" size="inline" className="text-sm font-medium" onClick={() => onSelect(item.id)}>{getItemName(item, definitions)}</Button>
            <span className="text-sm hint tabular-nums">{facts || definition.type}</span>
        </div>
        {more}
    </li>;

    return <div aria-label="Loadout" className="card split-detail">
        <header className="space-y-1">
            <h2 className="card-title">Loadout</h2>
            <p className="text-sm hint">What {character.name || 'your character'} has in use. The switches in the list put something in use or away.</p>
        </header>
        <StatStrip label="Loadout at a glance" columns={4} tiles={[
            { label: 'Soak', value: character.soak },
            { label: 'Defense', value: melee === ranged ? melee : `${melee}/${ranged}`, note: melee === ranged ? undefined : 'melee/ranged' },
            { label: 'Encumbrance', value: <span className={over > 0 ? 'error-text' : ''}>{carried}/{threshold}</span> },
            { label: 'Implants', value: <span className={implants.used > implants.limit ? 'error-text' : ''}>{implants.used}/{implants.limit}</span> },
        ]} />
        {over > 0 && <p className="text-sm error-text">You carry {over} too much. That adds {over} setback {over === 1 ? 'die' : 'dice'} to Agility and Brawn checks.</p>}

        <Section title="Weapons" help={<>
            <span>Put as many weapons in use as your character can handle. The app sets no limit, because some species have four arms and armor can carry mounted weapons.</span>
            <span>The rules for fighting with two weapons cover two at a time. More than that is up to your GM.</span>
        </>}>
            {weapons.length === 0 && <Nothing text="No weapon in use." action="Browse weapons" onClick={() => onBrowse('weapon')} />}
            <ul className="space-y-2">{weapons.map(({ item, definition, mods }) => {
                const weapon = getWeaponStats(definition, item, definitions);
                const attack = getAttackPool(weapon, mods, definitions, character);
                return row(item, definition, `Damage ${damageText(weapon, character.characteristics.brawn.total)} · crit ${weapon.crit ?? '—'} · ${rangeName(weapon.range)}`, <>
                    <WeaponLine weapon={weapon} definitions={definitions} />
                    {attack && <AttackDice attack={attack} name={getItemName(item, definitions)} />}
                </>);
            })}</ul>
            {mounts.length > 0 && <p className="text-sm hint">Your armor also offers: {mounts.join(', ')}.</p>}
        </Section>

        <Section title="Armor" help="Only one suit gives its soak, so putting on another takes the first one off. Something without soak, such as a personal deflector shield, can go with it.">
            {armor.length === 0 && <Nothing text="No armor worn." action="Browse armor" onClick={() => onBrowse('armor')} />}
            <ul className="space-y-2">{armor.map(({ item, definition }) => {
                const stats = getArmorStats(definition, item, definitions, character.forceRating);
                return row(item, definition, `Soak ${stats.soak} · defense ${stats.melee === stats.ranged ? stats.melee : `${stats.melee}/${stats.ranged}`}`);
            })}</ul>
        </Section>

        {inUse('implants').length > 0 && <Section title="Implants" help="An implant cap equals Brawn, or 6 for a droid. Some species and implants change it. Talents that raise it don't count here yet.">
            {implants.used > implants.limit && <p className="text-sm error-text">That's {implants.used - implants.limit} more than your character can have.</p>}
            <ul className="space-y-2">{inUse('implants').map(({ item, definition, mods }) => row(item, definition, item.count > 1 ? `× ${item.count}` : ' ', mods.length > 0 && <ModList mods={mods} definitions={definitions} />))}</ul>
        </Section>}
        {inUse('gear').length > 0 && <Section title="Gear in use">
            <ul className="space-y-2">{inUse('gear').map(({ item, definition, mods }) => row(item, definition, '', mods.length > 0 && <ModList mods={mods} definitions={definitions} />))}</ul>
        </Section>}
    </div>;
}

function Nothing({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
    return <div className="loadout-empty"><span className="hint">{text}</span><Button size="sm" variant="outline" onClick={onClick}>{action}</Button></div>;
}
