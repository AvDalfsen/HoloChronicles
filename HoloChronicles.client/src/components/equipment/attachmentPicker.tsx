import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getAttachmentPrice, getAttachmentProblem, getMostOfAttachment, suitsItem } from '@/domain/equipment/attachments';
import { isLooseCrystal, type EquipmentDefinitions } from '@/domain/equipment/definitions';
import { sourceAbbreviations } from '@/lib/sourceBooks';
import type { AttachmentDefinition, ItemDefinition, ItemKind, OwnedItem } from '@/types/equipment';
import type { ItemParts } from '@/domain/equipment/itemStats';
import { creditsText, ModList, rarityText, type ChangeEquipment } from './itemInfo';

/** The attachments made for an item, by name. */
export function getSuitableAttachments(kind: ItemKind, definition: ItemDefinition, parts: ItemParts, definitions: EquipmentDefinitions): AttachmentDefinition[] {
    return [...definitions.attachments.values()].filter(attachment => suitsItem(attachment, kind, definition, parts, definitions))
        .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Only shows what suits the item. Crystals are rare, so they have a picker of their own (`crystals`) with only those the
 * character has. What needs more hard points than are left can be seen, but not added.
 */
export function AttachmentPicker({ item, definition, definitions, pays, crystals, equipment, onChange, onClose, onFindCrystal }: {
    item: OwnedItem; definition: ItemDefinition; definitions: EquipmentDefinitions; pays: boolean; crystals: boolean;
    equipment: readonly OwnedItem[];
    onChange: ChangeEquipment; onClose: () => void; onFindCrystal: () => void;
}) {
    const [search, setSearch] = useState('');
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    const needle = search.trim().toLowerCase();
    const suitable = getSuitableAttachments(item.kind, definition, item, definitions)
        .filter(attachment => crystals ? attachment.isCrystal && equipment.some(owned => owned.key === attachment.key && isLooseCrystal(owned, definitions)) : !attachment.isCrystal);
    const shown = suitable.filter(attachment => attachment.name.toLowerCase().includes(needle))
        .map(attachment => ({ attachment, problem: getAttachmentProblem(attachment, item.kind, definition, item, definitions) }))
        .sort((a, b) => Number(!!a.problem) - Number(!!b.problem));
    const title = crystals ? 'Choose a crystal' : 'Add an attachment';
    return <div className="modal-backdrop items-start p-6" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label={title} onClick={event => event.stopPropagation()} className="modal w-full max-w-3xl max-h-full flex flex-col">
            <div className="flex items-center gap-3 p-3 border-b">
                <h3 className="dialog-title">{title}</h3>
                {crystals ? <span className="flex-1" /> : <label className="flex-1">
                    <span className="sr-only">Find an attachment</span>
                    <input type="search" autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder={`Find one of ${suitable.length}`} className="input w-full py-1" />
                </label>}
                <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}><X /></Button>
            </div>
            {crystals && <div className="flex flex-wrap items-center gap-3 px-4 pt-3 text-sm">
                <p className="hint flex-1">{suitable.length ? 'These are the crystals in your equipment that fit.' : equipment.some(owned => isLooseCrystal(owned, definitions)) ? 'None of your crystals fit in this.' : 'You don\'t own any crystals. Once you have one, add it to your equipment in Gear.'}</p>
                <Button size="sm" variant="outline" onClick={onFindCrystal}>Show crystals in Gear</Button>
            </div>}
            {error && <p role="alert" className="error-text px-4 pt-3">{error}</p>}
            <ul className="overflow-auto p-3 space-y-2">
                {shown.map(({ attachment, problem }) => {
                    const price = pays && !crystals ? getAttachmentPrice(attachment, definition) : 0;
                    const action = crystals ? 'Put it in' : price ? `Buy for ${creditsText(price)}` : pays && !attachment.price ? 'Add without a price' : 'Add for free';
                    const most = getMostOfAttachment(attachment);
                    return <li key={attachment.key} className={`attachment ${problem ? 'opacity-60' : ''}`}>
                        <div className="flex items-start gap-3">
                            <div className="flex-1">
                                <span className="font-medium">{attachment.name}</span>
                                <span className="block text-xs hint">{most ? `up to ${most}` : `${attachment.hp ?? 0} hard ${attachment.hp === 1 ? 'point' : 'points'}`} · {!crystals && `${attachment.price ? creditsText(getAttachmentPrice(attachment, definition)) : 'no price'} · rarity ${rarityText(attachment)} · `}{sourceAbbreviations(attachment.sources)}</span>
                            </div>
                            <Button size="sm" disabled={!!problem} aria-label={`${action}: ${attachment.name}`} onClick={() => {
                                const result = onChange({ type: 'attach', id: item.id, key: attachment.key, price });
                                if (result.ok) onClose();
                                else setError(result.message);
                            }}>{action}</Button>
                        </div>
                        {(attachment.baseMods?.length ?? 0) > 0 && <ModList mods={attachment.baseMods!} definitions={definitions} />}
                        {!most && (attachment.addedMods?.length ?? 0) > 0 && <details className="text-xs"><summary className="cursor-pointer hint">Mods you can install later ({attachment.addedMods!.length})</summary>
                            <ModList mods={attachment.addedMods!} definitions={definitions} /></details>}
                        {problem && <p className="text-xs">{problem}</p>}
                    </li>;
                })}
                {shown.length === 0 && !crystals && <li className="hint p-2">{suitable.length ? 'No attachment has that name.' : 'There are no attachments for this item.'}</li>}
            </ul>
        </div>
    </div>;
}
