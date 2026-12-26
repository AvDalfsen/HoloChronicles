import { useEffect, useRef, useState } from 'react';
import { Gem, Hammer, Minus, PersonStanding, Plus, Trash2 } from 'lucide-react';
import { BackgroundAndSources, Section } from '@/components/character/detailCard';
import { Button } from '@/components/ui/button';
import { getAttackPool } from '@/domain/equipment/attack';
import { getAttachmentPrice, getModPrice, getMostOfAttachment, hasOwnAttachments, hasRoomForCrystal, suitsItem } from '@/domain/equipment/attachments';
import { getItemDefinition, getItemName, isLooseCrystal, type EquipmentDefinitions } from '@/domain/equipment/definitions';
import { damageText, getArmorStats, getHardPoints, getItemMods, getWeaponStats, modText, rangeName } from '@/domain/equipment/itemStats';
import { groupInventory, type InventoryGroup } from '@/domain/equipment/loadout';
import { getCarriedEncumbrance } from '@/domain/equipment/totals';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { useArrowKeys } from '@/lib/useArrowKeys';
import type { Character } from '@/types/character';
import type { AttachmentDefinition, ItemDefinition, ItemKind, OwnedAttachment, OwnedItem } from '@/types/equipment';
import type { Species } from '@/types/species';
import { AttackDice } from './attackDice';
import { AttachmentPicker } from './attachmentPicker';
import { creditsText, ItemHeader, ItemStats, ModList, type ChangeEquipment } from './itemInfo';
import { Loadout } from './loadout';

/** The numbers that matter most for an item, in a few words. */
function summary(item: OwnedItem, definition: ItemDefinition, definitions: EquipmentDefinitions, character: Character): string {
    if (item.kind === 'weapon') {
        const weapon = getWeaponStats(definition, item, definitions);
        return `Damage ${damageText(weapon, character.characteristics.brawn.total)}, crit ${weapon.crit ?? '—'}, ${rangeName(weapon.range).toLowerCase()}`;
    }
    if (item.kind === 'armor') {
        const { soak, melee, ranged } = getArmorStats(definition, item, definitions, character.forceRating);
        return `Soak ${soak}, defense ${melee === ranged ? melee : `${melee}/${ranged}`}`;
    }
    return definition.type ?? '';
}

const GROUP_NAMES: Record<InventoryGroup['key'], string> = {
    weapons: 'Weapons in use', armor: 'Worn', implants: 'Implants', gear: 'Gear in use', stowed: 'Carried', left: 'Left behind',
};

/** What the character has, by how it's used, with everything that can be done with it. */
export function OwnedItems({ definitions, character, species, onChange, selectedId, onSelect, onBrowse, onFindCrystal, onCraft, onRemake }: {
    definitions: EquipmentDefinitions; character: Character; species?: Species; onChange: ChangeEquipment;
    /** Null shows everything that's in use. */
    selectedId: string | null; onSelect: (id: string | null) => void; onBrowse: (kind: ItemKind) => void;
    onFindCrystal: () => void; onCraft: () => void; onRemake: (item: OwnedItem) => void;
}) {
    const tableRef = useRef<HTMLTableElement>(null);
    const [message, setMessage] = useState<string | null>(null);
    useArrowKeys(tableRef, selectedId, onSelect);
    const selected = character.equipment.find(item => item.id === selectedId);
    const act: ChangeEquipment = change => {
        const result = onChange(change);
        setMessage(result.ok ? null : result.message);
        return result;
    };
    useEffect(() => setMessage(null), [selectedId]);

    return <div className="page-split">
        <div className="panel split-list">
            <div className="panel-bar justify-between">
                <Button size="sm" variant={selected ? 'outline' : 'default'} aria-pressed={!selected} title="Everything that's in use" onClick={() => onSelect(null)}><PersonStanding aria-hidden /> Loadout</Button>
                <Button size="sm" variant="outline" onClick={onCraft}><Hammer aria-hidden /> Craft an item</Button>
            </div>
            <div className="overflow-auto flex-1 min-h-0">
                <table ref={tableRef} className="data-table" aria-label="Inventory">
                    <thead className="table-header"><tr>
                        <th className="table-cell w-[42%]">Name</th>
                        <th className="table-cell-small"><span className="sr-only">Summary</span></th>
                        <th className="table-cell-small w-12" title="Encumbrance: what it adds to what you carry">Enc.</th>
                        <th className="table-cell-small w-20" title="What's in use gives its bonuses">In use</th>
                    </tr></thead>
                    {groupInventory(character.equipment, definitions).map(({ key, items }) => <tbody key={key}>
                        <tr className="table-group-row"><td colSpan={4} className="px-4 py-1 text-xs font-semibold hint">{GROUP_NAMES[key]}</td></tr>
                        {items.map(item => {
                            const definition = getItemDefinition(item, definitions);
                            const name = getItemName(item, definitions);
                            return <tr key={item.id} data-key={item.id} onClick={() => onSelect(item.id)}
                                className={`table-row ${item.id === selectedId ? 'table-row-selected' : ''}`}>
                                <td className="table-cell font-medium">{name}{item.count > 1 && <span className="font-normal hint"> × {item.count}</span>}</td>
                                <td className="table-cell-small text-xs hint break-words">{definition ? summary(item, definition, definitions, character) : 'Not in the game data'}</td>
                                <td className="table-cell-small tabular-nums">{item.carried ? definition ? getCarriedEncumbrance(item, definition, definitions) : '—'
                                    : <span className="hint" title="It's not with you, so it weighs nothing">—</span>}</td>
                                <td className="table-cell-small">{!isLooseCrystal(item, definitions) && <input type="checkbox" role="switch" className="switch" checked={item.equipped} aria-label={`${name} in use`}
                                    onClick={event => event.stopPropagation()}
                                    onChange={event => act({ type: 'equip', id: item.id, equipped: event.target.checked })} />}</td>
                            </tr>;
                        })}
                    </tbody>)}
                </table>
                {character.equipment.length === 0 && <p className="hint p-4">
                    Your inventory is empty. Pick something in Weapons, Armor or Gear, or make it yourself.
                </p>}
            </div>
            {message && <p role="alert" className="error-text p-3 border-t">{message}</p>}
        </div>
        {selected ? <OwnedDetail key={selected.id} item={selected} definitions={definitions} character={character} onChange={act}
            onFindCrystal={onFindCrystal} onRemake={onRemake} />
            : <Loadout definitions={definitions} character={character} species={species} onSelect={onSelect} onBrowse={onBrowse} />}
    </div>;
}

/** One thing that the character has: in the inventory, and beside the shop. */
export function OwnedDetail({ item, definitions, character, onChange, onFindCrystal, onRemake }: {
    item: OwnedItem; definitions: EquipmentDefinitions; character: Character; onChange: ChangeEquipment;
    onFindCrystal: () => void; onRemake: (item: OwnedItem) => void;
}) {
    const definition = getItemDefinition(item, definitions);
    if (!definition) return <div className="card split-detail">
        <h2 className="card-title">{getItemName(item, definitions)}</h2>
        <p className="hint">The game data doesn't have this item (any more), so it gives no bonuses. It stays here in case it comes back.</p>
        <Button size="sm" variant="outline" onClick={() => onChange({ type: 'remove', id: item.id, count: item.count, price: 0 })}><Trash2 aria-hidden /> Remove</Button>
    </div>;
    const hardPoints = getHardPoints(definition, item, definitions);
    const attack = item.kind === 'weapon' ? getAttackPool(getWeaponStats(definition, item, definitions), getItemMods(definition, item, definitions), definitions, character) : null;
    return <div className="split-side">
        <div aria-label="Item details" className="card split-detail">
            <ItemHeader kind={item.kind} definition={definition} title={getItemName(item, definitions)}>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                    {!isLooseCrystal(item, definitions) && <label className="flex items-center gap-2 cursor-pointer" title="Then it gives its bonuses">
                        <input type="checkbox" role="switch" className="switch" checked={item.equipped} onChange={event => onChange({ type: 'equip', id: item.id, equipped: event.target.checked })} />
                        In use
                    </label>}
                    <label className="flex items-center gap-2 cursor-pointer" title="With you, so it counts for encumbrance">
                        <input type="checkbox" role="switch" className="switch" checked={item.carried} onChange={event => onChange({ type: 'carry', id: item.id, carried: event.target.checked })} />
                        Carried
                    </label>
                    {item.crafted && <Button size="sm" variant="outline" onClick={() => onRemake(item)}><Hammer aria-hidden /> Change how it's made</Button>}
                </div>
            </ItemHeader>
            <ItemStats kind={item.kind} definition={definition} parts={item} definitions={definitions}
                brawn={character.characteristics.brawn.total} forceRating={character.forceRating} />
            {attack && <Section title="Attack"><AttackDice attack={attack} name={getItemName(item, definitions)} /></Section>}
            {(hardPoints.total > 0 || item.attachments.length > 0 || hasOwnAttachments(item.kind, definition, definitions)) && <Attachments item={item} definition={definition} definitions={definitions}
                character={character} onChange={onChange} onFindCrystal={onFindCrystal} />}
            <Section title="Your notes">
                <div className="space-y-2">
                    <TextField label="Your name for it" placeholder={definition.name} value={item.name ?? ''} onSave={name => onChange({ type: 'describe', id: item.id, name })} />
                    <TextField label="Notes" multiline value={item.notes ?? ''} onSave={notes => onChange({ type: 'describe', id: item.id, notes })} />
                </div>
            </Section>
            <BackgroundAndSources description={definition.description ?? ''} sources={definition.sources} />
        </div>
        <SellBox item={item} definition={definition} definitions={definitions} onChange={onChange} />
    </div>;
}

/** Saves when the player leaves the field, not at every letter. */
function TextField({ label, value, onSave, placeholder, multiline }: { label: string; value: string; onSave: (value: string) => void; placeholder?: string; multiline?: boolean }) {
    const [text, setText] = useState(value);
    const shared = {
        value: text, placeholder, className: 'input w-full', onBlur: () => { if (text !== value) onSave(text); },
        onChange: (event: { target: { value: string } }) => setText(event.target.value),
    };
    return <label className="flex flex-col gap-1 text-xs hint">{label}{multiline ? <textarea rows={2} {...shared} /> : <input type="text" {...shared} />}</label>;
}

function Attachments({ item, definition, definitions, character, onChange, onFindCrystal }: {
    item: OwnedItem; definition: ItemDefinition; definitions: EquipmentDefinitions; character: Character; onChange: ChangeEquipment;
    onFindCrystal: () => void;
}) {
    const [picking, setPicking] = useState<'attachment' | 'crystal' | null>(null);
    const [pays, setPays] = useState(true);
    const { total, used } = getHardPoints(definition, item, definitions);
    // Gear with attachments of its own takes each of them once, and they don't always need hard points.
    const own = hasOwnAttachments(item.kind, definition, definitions)
        ? [...definitions.attachments.values()].filter(attachment => suitsItem(attachment, item.kind, definition, item, definitions)) : null;
    const hasMore = !own || own.some(({ key }) => !item.attachments.some(attachment => attachment.key === key));
    const usesHardPoints = !own || own.some(({ hp }) => !!hp);
    const takesCrystal = item.count === 1 && total > 0 && hasRoomForCrystal(item.kind, definition, item, definitions);
    const needsCrystal = takesCrystal && !getWeaponStats(definition, item, definitions).damage;
    const addCrystal = <Button size="sm" variant={needsCrystal ? 'default' : 'outline'} onClick={() => setPicking('crystal')}><Gem aria-hidden /> Add a crystal</Button>;
    return <Section title="Attachments" help={!usesHardPoints ? 'These are made for this item and take no hard points.' : <>
        <span>An attachment takes hard points. Its mods are installed one by one, for 100 credits each unless it says otherwise.</span>
        <span>A mod that you failed to install can't be tried again on the same attachment.</span>
    </>}>
        {needsCrystal && <div className="callout flex flex-wrap items-center gap-3 p-3">
            <span className="todo flex-1">This hilt does no damage until it has a crystal</span>
            {addCrystal}
        </div>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {usesHardPoints && <span className={used > total ? 'error-text' : 'hint'}>{Math.max(0, total - used)} of {total} hard {total === 1 ? 'point' : 'points'} free</span>}
            <label className="flex items-center gap-2 cursor-pointer" title="Turn this off to change attachments and mods without spending credits">
                <input type="checkbox" role="switch" className="switch" checked={pays} onChange={event => setPays(event.target.checked)} /> Pay with credits
            </label>
            {item.count === 1 && <span className="ml-auto flex gap-2">
                {takesCrystal && !needsCrystal && addCrystal}
                {hasMore && <Button size="sm" variant="outline" onClick={() => setPicking('attachment')}><Plus aria-hidden /> Add attachment</Button>}
            </span>}
        </div>
        {item.attachments.map((owned, index) => {
            const attachment = definitions.attachments.get(owned.key);
            // A crystal goes back to the equipment, so only its mods give credits back.
            const isCrystal = !!attachment?.isCrystal;
            const most = attachment && getMostOfAttachment(attachment);
            const paid = attachment ? (isCrystal ? 0 : getAttachmentPrice(attachment, definition)) + owned.mods.reduce((sum, mod) => sum + mod.installed + (mod.failed ?? 0), 0) * getModPrice(attachment) : 0;
            return <div key={index} className="attachment" role="group" aria-label={attachment?.name ?? owned.key}>
                <div className="flex items-center gap-2">
                    <span className="font-medium flex-1">{attachment?.name ?? owned.key} <span className="text-xs font-normal hint">
                        {owned.builtIn ? 'built in' : most ? '' : `${attachment?.hp ?? 0} hard ${attachment?.hp === 1 ? 'point' : 'points'}`}</span></span>
                    {!owned.builtIn && <Button size="inline" variant="link" title={[isCrystal && 'Goes back to your equipment', pays && paid > 0 && `Gives back ${creditsText(paid)}`].filter(Boolean).join('. ') || undefined}
                        onClick={() => onChange({ type: 'detach', id: item.id, index, price: pays ? paid : 0 })}>Take off</Button>}
                </div>
                {most ? <NumberOf most={most} owned={owned} attachment={attachment} definitions={definitions} price={pays ? getModPrice(attachment) : 0} character={character}
                    onChange={(more, price) => onChange({ type: 'mod', id: item.id, attachment: index, mod: 0, installed: more, failed: 0, price: Math.abs(price), refunds: price < 0 })} />
                    : !attachment ? <p className="hint">The game data doesn't have this attachment (any more).</p> : <>
                    {(attachment.baseMods?.length ?? 0) > 0 && <ModList mods={attachment.baseMods!} definitions={definitions} />}
                    {(attachment.addedMods ?? []).map((mod, modIndex) => {
                        const state = owned.mods.find(entry => entry.index === modIndex);
                        const installed = state?.installed ?? 0, failed = state?.failed ?? 0, room = (mod.count || 1) - installed - failed;
                        const text = modText({ ...mod, count: 1 }, definitions);
                        const price = pays ? getModPrice(attachment) : 0;
                        const change = (installedNow: number, failedNow: number, cost: number) =>
                            onChange({ type: 'mod', id: item.id, attachment: index, mod: modIndex, installed: installedNow, failed: failedNow, price: cost });
                        return <div key={modIndex} className="flex items-start gap-2 border-t pt-2" role="group" aria-label={`Mod ${modIndex + 1}`}>
                            <div className="flex-1"><FormattedDescription description={text} />
                                <span className="text-xs hint">{installed} of {mod.count || 1} installed{failed > 0 && <span className="error-text"> · {failed} failed</span>}</span></div>
                            <Button size="icon" variant="step" className="w-6 h-6" aria-label="Undo this mod" title="Undo the last one, without getting credits back"
                                disabled={!installed && !failed} onClick={() => change(failed ? installed : installed - 1, failed ? failed - 1 : 0, 0)}><Minus className="w-3.5 h-3.5" /></Button>
                            <Button size="icon" variant="step" className="w-6 h-6" aria-label="Install this mod" title={price ? `Install for ${creditsText(price)}` : 'Install'}
                                disabled={room < 1 || (price > character.credits && pays)} onClick={() => change(installed + 1, failed, price)}><Plus className="w-3.5 h-3.5" /></Button>
                            <Button size="inline" variant="link" className="mt-1" title="The check to install it failed, so this one can't be tried again" disabled={room < 1}
                                onClick={() => change(installed, failed + 1, price)}>Failed</Button>
                        </div>;
                    })}
                </>}
            </div>;
        })}
        {picking && <AttachmentPicker item={item} definition={definition} definitions={definitions} pays={pays} crystals={picking === 'crystal'}
            equipment={character.equipment} onChange={onChange} onClose={() => setPicking(null)} onFindCrystal={onFindCrystal} />}
    </Section>;
}

const SHARES = [100, 75, 50, 25];

/** How many of the same attachment are on the item, such as pouches on a backpack. The first one is the attachment itself. */
function NumberOf({ most, owned, attachment, definitions, price, character, onChange }: {
    most: number; owned: OwnedAttachment; attachment: AttachmentDefinition; definitions: EquipmentDefinitions; price: number; character: Character;
    onChange: (more: number, price: number) => void;
}) {
    const more = owned.mods[0]?.installed ?? 0;
    return <div className="flex items-center gap-2">
        <div className="flex-1">
            <ModList mods={[{ ...attachment.baseMods![0], count: more + 1 }]} definitions={definitions} />
            <span className="text-xs hint">{more + 1} of at most {most}</span>
        </div>
        <Button size="icon" variant="step" className="w-6 h-6" aria-label="One less" title={price ? `Gives back ${creditsText(price)}` : 'One less'}
            disabled={more < 1} onClick={() => onChange(more - 1, -price)}><Minus className="w-3.5 h-3.5" /></Button>
        <Button size="icon" variant="step" className="w-6 h-6" aria-label="One more" title={price ? `Add for ${creditsText(price)}` : 'One more'}
            disabled={more + 1 >= most || (price > character.credits && !character.unlimitedExperience)} onClick={() => onChange(more + 1, price)}><Plus className="w-3.5 h-3.5" /></Button>
    </div>;
}

function SellBox({ item, definition, definitions, onChange }: { item: OwnedItem; definition: ItemDefinition; definitions: EquipmentDefinitions; onChange: ChangeEquipment }) {
    const [count, setCount] = useState('1');
    const amount = Number(count);
    const isValid = Number.isSafeInteger(amount) && amount > 0 && amount <= item.count;
    const each = (definition.price ?? 0) + item.attachments.reduce((sum, { key, builtIn, mods }) => {
        const attachment = definitions.attachments.get(key);
        return attachment && !builtIn ? sum + getAttachmentPrice(attachment, definition) + mods.reduce((total, mod) => total + mod.installed, 0) * getModPrice(attachment) : sum;
    }, 0);
    const [price, setPrice] = useState<string | null>(null);
    const total = price === null ? each * (isValid ? amount : 1) : Number(price);
    const remove = (paid: number) => onChange({ type: 'remove', id: item.id, count: amount, price: paid });
    // Every field is always there, so the buttons stay in the same place for every item.
    return <section aria-label="Sell or remove" className="card sell-bar">
        <label className="flex flex-col text-xs hint">Number
            <input type="number" min={1} max={item.count} disabled={item.count === 1} title={`You have ${item.count}`} value={count} onChange={event => setCount(event.target.value)} className="input w-16 py-1.5" /></label>
        <label className="flex flex-col text-xs hint">Credits you get
            <input type="number" min={0} value={price ?? String(total)} onChange={event => setPrice(event.target.value)} className="input w-24 py-1.5" /></label>
        <span className="flex gap-1 pb-1" role="group" aria-label="Part of the price">{SHARES.map(share => <button key={share} type="button" disabled={each === 0} className="chip chip-off disabled:opacity-50"
            title={share === 100 ? 'The full price, for undoing a purchase' : undefined}
            onClick={() => setPrice(share === 100 ? null : String(Math.floor(each * (isValid ? amount : 1) * share / 100)))}>{share}%</button>)}</span>
        <Button size="sm" variant="outline" disabled={!isValid || !Number.isSafeInteger(total) || total < 0 || price === ''} onClick={() => remove(total)}>Sell</Button>
        <Button size="sm" variant="destructive" className="ml-auto" disabled={!isValid} onClick={() => remove(0)}><Trash2 aria-hidden /> Remove</Button>
    </section>;
}
