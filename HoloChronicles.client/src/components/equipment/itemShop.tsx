import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BackgroundAndSources, Section } from '@/components/character/detailCard';
import { Die } from '@/components/dice/die';
import { Button } from '@/components/ui/button';
import { FilterDialog, FilterSummary, usePersistentFilters } from '@/components/ui/filterPanel';
import { getSkillDicePool } from '@/domain/character/skills';
import { createPool, listDice } from '@/domain/dice/dice';
import { getAttackPool } from '@/domain/equipment/attack';
import { CRYSTAL_TYPE, getItemDefinition, getItemName, type EquipmentDefinitions } from '@/domain/equipment/definitions';
import { damageText, getArmorStats, getHardPoints, getItemEncumbrance, getItemMods, getWeaponStats, NO_PARTS, RANGES, rangeName, type ItemParts } from '@/domain/equipment/itemStats';
import { matchesFilters } from '@/lib/filters';
import { officialBooksOnly } from '@/lib/officialBooks';
import { useArrowKeys } from '@/lib/useArrowKeys';
import { equipmentFilterGroups } from '@/pages/character/equipmentFilters';
import type { Character } from '@/types/character';
import type { ItemDefinition, ItemKind, OwnedItem } from '@/types/equipment';
import { AttackDice } from './attackDice';
import { creditsText, ItemHeader, ItemStats, KIND_NAMES, rarityText, type ChangeEquipment } from './itemInfo';
import { OwnedDetail } from './ownedItems';
import { QuickFilter } from './quickFilter';

/** The filter that's always in view. Armor has none that sorts it as clearly. */
const QUICK_FILTERS: Record<ItemKind, string | null> = { weapon: 'skill', armor: null, gear: 'type' };

interface Column {
    key: string;
    label: string;
    title?: string;
    /** A class for its width. The other columns share what's left. */
    width?: string;
    text: (item: ItemDefinition, parts: ItemParts) => string | number;
    /** What it's sorted by, when that isn't the text. */
    order?: (item: ItemDefinition) => number;
}

const PRICE: Column[] = [
    { key: 'price', label: 'Price', text: item => item.price === undefined ? '—' : item.price.toLocaleString('en'), order: item => item.price ?? 0 },
    { key: 'rarity', label: 'Rarity', title: '(R) means restricted', text: rarityText, order: item => item.rarity ?? 0 },
];

function getColumns(kind: ItemKind, definitions: EquipmentDefinitions): Column[] {
    const encumbrance: Column = { key: 'encumbrance', label: 'Enc.', title: 'Encumbrance', text: (item, parts) => getItemEncumbrance(item, parts, definitions) };
    if (kind === 'gear') return [encumbrance, ...PRICE];
    if (kind === 'armor') return [
        { key: 'soak', label: 'Soak', text: (item, parts) => getArmorStats(item, parts, definitions).soak },
        { key: 'defense', label: 'Defense', text: (item, parts) => getArmorStats(item, parts, definitions).melee },
        encumbrance,
        { key: 'hp', label: 'HP', title: 'Hard points', text: (item, parts) => getHardPoints(item, parts, definitions).total },
        ...PRICE,
    ];
    const stats = (item: ItemDefinition, parts: ItemParts = NO_PARTS) => getWeaponStats(item, parts, definitions);
    return [
        { key: 'damage', label: 'Dam.', title: 'Damage. Br means your Brawn', text: (item, parts) => damageText(stats(item, parts)), order: item => stats(item).damage ?? -1 },
        { key: 'crit', label: 'Crit', title: 'Critical rating', text: (item, parts) => stats(item, parts).crit ?? '—', order: item => stats(item).crit ?? 99 },
        { key: 'range', label: 'Range', width: 'w-[17%]', text: (item, parts) => rangeName(stats(item, parts).range), order: item => RANGES.indexOf(stats(item).range as typeof RANGES[number]) },
        ...PRICE,
    ];
}

/** The same for both tables, so that their columns line up. */
const ColumnWidths = ({ columns }: { columns: Column[] }) => <colgroup><col className="w-[38%]" />{columns.map(({ key, width }) => <col key={key} className={width} />)}</colgroup>;

interface Row {
    item: ItemDefinition;
    cells: (string | number)[];
    priceIndex: number;
}

/** Everything of one kind that can be bought: a list to pick from, and what the picked one does. */
export function ItemShop({ kind, definitions, character, onChange, onFindCrystal, onRemake, startType }: {
    kind: ItemKind; definitions: EquipmentDefinitions; character: Character; onChange: ChangeEquipment;
    onFindCrystal: () => void; onRemake: (item: OwnedItem) => void;
    /** Shows only this type of gear at first. */
    startType?: string;
}) {
    const [pickedKey, setPickedKey] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    /** Something the character has, when that's open instead of something from the shop. */
    const [ownedId, setOwnedId] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [sort, setSort] = useState<{ column: string; down: boolean }>({ column: 'name', down: false });
    const savedFilters = usePersistentFilters(`equipment-${kind}`);
    const tableRef = useRef<HTMLTableElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const select = useCallback((key: string) => {
        setPickedKey(key);
        setOwnedId(null);
        setMessage(null);
    }, []);
    const showOwned = (id: string) => {
        setOwnedId(id);
        setMessage(null);
    };
    const changeOwned: ChangeEquipment = change => {
        const result = onChange(change);
        setMessage(result.ok ? null : result.message);
        return result;
    };

    const items = useMemo(() => [...definitions.items[kind].values()].sort((a, b) => a.name.localeCompare(b.name)), [definitions, kind]);
    const columns = useMemo(() => getColumns(kind, definitions), [definitions, kind]);
    const owned = character.equipment.filter(item => item.kind === kind);
    const ownedItem = owned.find(item => item.id === ownedId);
    const rows = useMemo(() => new Map(items.map(item => [item, {
        item, cells: columns.map(column => column.text(item, NO_PARTS)), priceIndex: columns.findIndex(({ key }) => key === 'price'),
    }])), [items, columns]);
    const { credits, forceRating } = character;
    const brawn = character.characteristics.brawn.total;
    const filterGroups = useMemo(() => equipmentFilterGroups(kind, items, definitions, { credits, brawn, forceRating }), [kind, items, definitions, credits, brawn, forceRating]);
    const filters = savedFilters.forData(filterGroups, officialBooksOnly(filterGroups));
    const needle = search.trim().toLowerCase();
    const shown = items.filter(item => (!needle || [item.name, item.type].some(text => text?.toLowerCase().includes(needle))) && matchesFilters(item, filterGroups, filters.state));

    const column = columns.find(({ key }) => key === sort.column);
    if (column) {
        const order = column.order ?? ((item: ItemDefinition) => Number(column.text(item, NO_PARTS)));
        const value = new Map(shown.map(item => [item, order(item)]));
        shown.sort((a, b) => (value.get(a)! - value.get(b)!) * (sort.down ? -1 : 1));
    } else if (sort.down) shown.reverse();
    // By name, the long lists are easier to read with a heading for each skill or type.
    const heading = (item: ItemDefinition) => column ? '' : kind === 'weapon' ? definitions.skills.get(item.skillKey ?? '')?.name ?? '' : kind === 'gear' ? item.type ?? '' : '';
    const groups = new Map<string, Row[]>();
    for (const item of shown) groups.set(heading(item), [...groups.get(heading(item)) ?? [], rows.get(item)!]);
    const sortedGroups = [...groups].sort(([a], [b]) => a.localeCompare(b));

    // Something is always open: at first, that's the top of the list.
    const selectedKey = ownedItem ? null : pickedKey ?? sortedGroups[0]?.[1][0].item.key ?? null;
    useArrowKeys(tableRef, selectedKey, select);
    useEffect(() => {
        if (cardRef.current) cardRef.current.scrollTop = 0;
    }, [selectedKey]);
    const quickGroup = filterGroups.find(({ key }) => key === QUICK_FILTERS[kind]);
    useEffect(() => {
        if (startType) filters.setState({ ...filters.state, type: { combine: 'or', chips: { [startType]: 'include' } } });
        // Only when the page opens: after that, it's up to the player.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const isTooExpensive = (item: ItemDefinition) => (item.price ?? 0) > character.credits && !character.unlimitedExperience;

    const counts = new Map<string, number>();
    for (const item of owned) if (item.key) counts.set(item.key, (counts.get(item.key) ?? 0) + item.count);
    const selected = definitions.items[kind].get(selectedKey ?? '');
    const names = KIND_NAMES[kind];
    const attack = selected && kind === 'weapon'
        ? getAttackPool(getWeaponStats(selected, NO_PARTS, definitions), getItemMods(selected, NO_PARTS, definitions), definitions, character) : null;

    const sortHeader = (key: string, label: string, title?: string) => {
        const isSorted = sort.column === key;
        const Arrow = sort.down ? ArrowDown : ArrowUp;
        return <button type="button" className="sort-button" title={title ?? `Sort by ${label.toLowerCase()}`}
            onClick={() => setSort({ column: key, down: isSorted && !sort.down })}>
            {label}{isSorted && <Arrow aria-hidden className="w-3 h-3" />}
        </button>;
    };
    const sorted = (key: string) => sort.column === key ? (sort.down ? 'descending' : 'ascending') : undefined;

    return <div className="page-split">
        <div className="split-list gap-3">
            <div className="panel flex-1 min-h-0 flex flex-col">
                <div className="panel-bar">
                    <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>Filter</Button>
                    <label className="flex-1">
                        <span className="sr-only">Find a {names.one}</span>
                        <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                            placeholder={`Find a ${names.one}`} className="w-full border rounded px-2 py-1 text-sm" />
                    </label>
                    <span className="text-xs hint tabular-nums" aria-label={`${shown.length} of ${items.length} shown`}>{shown.length}/{items.length}</span>
                    <Button variant="outline" size="sm" title="Back to your default filters" onClick={filters.resetToDefault}>Reset to default</Button>
                </div>
                {quickGroup && <QuickFilter group={quickGroup} state={filters.state} onChange={filters.setState} />}
                <FilterSummary groups={filterGroups.filter(group => group !== quickGroup)} state={filters.state} onChange={filters.setState} />
                <div className="overflow-auto flex-1 min-h-0">
                    <table ref={tableRef} className="data-table" aria-label={names.many}>
                        <ColumnWidths columns={columns} />
                        <thead className="table-header"><tr>
                            <th className="table-cell" aria-sort={sorted('name')}>{sortHeader('name', 'Name')}</th>
                            {columns.map(({ key, label, title }) => <th key={key} className="table-cell-small" aria-sort={sorted(key)}>{sortHeader(key, label, title)}</th>)}
                        </tr></thead>
                        {sortedGroups.map(([name, rows]) => <tbody key={name}>
                            {name && <tr className="table-group-row"><td colSpan={columns.length + 1} className="px-4 py-1 text-xs font-semibold hint">
                                <span className="flex items-center gap-2">{name}{kind === 'weapon' && <SkillDice skillKey={rows[0].item.skillKey} definitions={definitions} character={character} />}</span></td></tr>}
                            {rows.map(row => <ShopRow key={row.item.key} row={row} owned={counts.get(row.item.key) ?? 0} tooExpensive={isTooExpensive(row.item)} selected={row.item.key === selectedKey} onSelect={select} />)}
                        </tbody>)}
                    </table>
                    {shown.length === 0 && <p className="hint p-4">Nothing matches your search and filters.</p>}
                </div>
            </div>
            <OwnedOfKind kind={kind} owned={owned} columns={columns} definitions={definitions} selectedId={ownedId} onSelect={showOwned} message={message} />
        </div>
        {filtersOpen && <FilterDialog groups={filterGroups} state={filters.state} onChange={filters.setState} onClose={() => setFiltersOpen(false)}
            shown={shown.length} total={items.length} hasSavedDefault={filters.hasSavedDefault}
            onSaveDefault={() => filters.saveDefault(filters.state)} onForgetSavedDefault={filters.forgetSavedDefault} onResetToDefault={filters.resetToDefault} />}
        {ownedItem ? <OwnedDetail key={ownedItem.id} item={ownedItem} definitions={definitions} character={character} onChange={changeOwned}
            onFindCrystal={onFindCrystal} onRemake={onRemake} />
            : selected ? <div ref={cardRef} aria-label="Item details" className="card split-detail">
            <ItemHeader kind={kind} definition={selected} title={selected.name}>
                {counts.get(selected.key) && <p className="text-sm text-primary font-medium">
                    You have {counts.get(selected.key)}. <Button variant="link" size="inline" className="text-sm"
                        onClick={() => showOwned(owned.find(item => item.key === selected.key)!.id)}>Show it</Button>
                </p>}
                <BuyBox key={selected.key} kind={kind} item={selected} character={character} onChange={onChange} />
            </ItemHeader>
            <ItemStats kind={kind} definition={selected} parts={NO_PARTS} definitions={definitions}
                brawn={character.characteristics.brawn.total} forceRating={character.forceRating} />
            {attack && <Section title="Your attack"><AttackDice attack={attack} name={selected.name} /></Section>}
            <BackgroundAndSources description={selected.description ?? ''} sources={selected.sources} />
        </div> : <div className="card split-detail split-empty hint">
            Nothing matches, so there's nothing to show. Try fewer filters.
        </div>}
    </div>;
}

/** Drawn again only when it changes, because these lists have hundreds of rows. */
const ShopRow = memo(function ShopRow({ row: { item, cells, priceIndex }, owned, tooExpensive, selected, onSelect }: { row: Row; owned: number; tooExpensive: boolean; selected: boolean; onSelect: (key: string) => void }) {
    return <tr data-key={item.key} onClick={() => onSelect(item.key)} className={`table-row ${selected ? 'table-row-selected' : ''}`}>
        <td className="table-cell font-medium">{item.name}{owned > 0 && <span className="ml-2 text-xs font-normal text-primary">(owned{owned > 1 && `: ${owned}`})</span>}</td>
        {cells.map((cell, index) => <td key={index} className={`table-cell-small tabular-nums ${tooExpensive && index === priceIndex ? 'hint' : ''}`}
            title={tooExpensive && index === priceIndex ? 'More than you have' : undefined}>{cell}</td>)}
    </tr>;
});

/** What the character has of this kind, below the shop and in the same columns, so that it's easy to click between the two. */
function OwnedOfKind({ kind, owned, columns, definitions, selectedId, onSelect, message }: {
    kind: ItemKind; owned: readonly OwnedItem[]; columns: Column[]; definitions: EquipmentDefinitions;
    selectedId: string | null; onSelect: (id: string) => void; message: string | null;
}) {
    const tableRef = useRef<HTMLTableElement>(null);
    useArrowKeys(tableRef, selectedId, onSelect);
    const title = `Your ${KIND_NAMES[kind].many.toLowerCase()}`;
    return <section aria-label={title} className="panel owned-of-kind">
        {!owned.length ? <p className="px-4 py-2 text-xs hint">{title}: none yet</p> : <div className="overflow-auto min-h-0">
            <table ref={tableRef} className="data-table" aria-label={title}>
                <ColumnWidths columns={columns} />
                <thead className="table-header"><tr>
                    <th className="table-cell text-foreground">{title}</th>
                    {columns.map(({ key, label, title }) => <th key={key} className="table-cell-small" title={title}>{label}</th>)}
                </tr></thead>
                <tbody>{owned.map(item => {
                    const definition = getItemDefinition(item, definitions);
                    return <tr key={item.id} data-key={item.id} onClick={() => onSelect(item.id)} className={`table-row ${item.id === selectedId ? 'table-row-selected' : ''}`}>
                        <td className="table-cell font-medium">
                            {getItemName(item, definitions)}{item.count > 1 && <span className="font-normal hint"> × {item.count}</span>}
                            {item.equipped && <span className="ml-2 text-xs font-normal text-primary">(in use)</span>}
                        </td>
                        {columns.map(column => <td key={column.key} className="table-cell-small tabular-nums">{definition ? column.text(definition, item) : '—'}</td>)}
                    </tr>;
                })}</tbody>
            </table>
        </div>}
        {message && <p role="alert" className="error-text px-4 py-2 border-t text-sm">{message}</p>}
    </section>;
}

/** The dice that the character rolls with a skill, beside its heading. */
function SkillDice({ skillKey, definitions, character }: { skillKey: string | undefined; definitions: EquipmentDefinitions; character: Character }) {
    const skill = definitions.skills.get(skillKey ?? '');
    const dice = skill && getSkillDicePool(character, skill);
    if (!dice?.ok) return null;
    return <span className="inline-flex items-center gap-0.5 text-sm" title={`What you roll for ${skill!.name}`}>
        {listDice(createPool({ proficiency: dice.proficiency, ability: dice.ability })).map((type, index) => <Die key={index} type={type} />)}
    </span>;
}

/** One click for the list price or for free. Another number or price is there for who needs it. */
function BuyBox({ kind, item, character, onChange }: { kind: ItemKind; item: ItemDefinition; character: Character; onChange: ChangeEquipment }) {
    const listPrice = item.price ?? 0;
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState('1');
    const [price, setPrice] = useState(listPrice ? String(listPrice) : '');
    const [message, setMessage] = useState<{ text: string; failed: boolean; id?: string } | null>(null);
    const total = Number(count) * Number(price);
    const isCount = Number.isSafeInteger(Number(count)) && Number(count) > 0;
    const isValid = isCount && price !== '' && Number.isSafeInteger(total) && total >= 0;
    const tooExpensive = isValid && total > character.credits && !character.unlimitedExperience;
    const add = (paid: number) => {
        const result = onChange({ type: 'add', kind, key: item.key, count: Number(count), price: paid });
        setMessage(result.ok ? { text: `Added${Number(count) > 1 ? ` ${count}` : ''}${paid ? ` for ${creditsText(paid)}` : ' for free'}.`, failed: false, id: result.id }
            : { text: result.message, failed: true });
    };
    const added = character.equipment.find(({ id }) => id === message?.id);
    const percent = listPrice > 0 && price !== '' ? Math.round(Number(price) / listPrice * 100) : '';
    return <section aria-label="Buy" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
            {(listPrice > 0 || open) && <Button size="sm" disabled={!isValid || tooExpensive} onClick={() => add(total)}>Buy{isValid ? ` for ${creditsText(total)}` : ''}</Button>}
            <Button size="sm" variant="outline" disabled={!isCount} onClick={() => add(0)}>Add for free</Button>
            <Button size="inline" variant="link" aria-expanded={open} onClick={() => setOpen(!open)}>Other number or price</Button>
        </div>
        {listPrice === 0 && <p className="text-sm hint">The game data has no price for this. Agree on one with your GM, or add it for free.</p>}
        {open && <div className="callout flex flex-wrap items-end gap-3">
            <label className="flex flex-col text-xs hint">Number
                <input type="number" min={1} value={count} onChange={event => setCount(event.target.value)} className="input w-20 py-1.5" /></label>
            <label className="flex flex-col text-xs hint">Price each
                <input type="number" min={0} value={price} onChange={event => setPrice(event.target.value)} className="input w-28 py-1.5" /></label>
            {listPrice > 0 && <label className="flex flex-col text-xs hint">% of list price
                <input type="number" min={0} step={5} value={percent} onChange={event => setPrice(event.target.value === '' ? '' : String(Math.round(listPrice * Number(event.target.value) / 100)))}
                    className="input w-24 py-1.5" /></label>}
        </div>}
        {tooExpensive && <p className="text-sm hint">You have {creditsText(character.credits)}. You can add more in <Link className="link" to="/character/build/overview">Overview</Link>.</p>}
        {message && <p role="status" className={message.failed ? 'text-sm error-text' : 'text-sm text-success'}>{message.text}
            {added && !added.equipped && item.type !== CRYSTAL_TYPE && <> <Button size="inline" variant="link" className="text-sm"
                onClick={() => onChange({ type: 'equip', id: added.id, equipped: true })}>Put it in use</Button></>}
            {added?.equipped && ' It\'s in use.'}</p>}
    </section>;
}
