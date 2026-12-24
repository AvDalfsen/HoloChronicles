import { Cpu, Minus, Plus } from 'lucide-react';
import type { Character, CharacteristicKey } from '@/types/character';
import type { Characteristic } from '@/types/characteristic';
import type { Species } from '@/types/species';
import { Button } from '@/components/ui/button';
import { InfoToggle } from '@/components/character/detailCard';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { planCharacteristicPurchaseChange } from '@/domain/character/characteristics';
import { CHARACTERISTIC_KEYS, getCharacteristicKey, getTalentBonus, recalculateTotalCharacteristic } from '@/domain/character/derivedStats';

/** What else a characteristic raises, besides the dice pools of its skills. */
const RAISES: Partial<Record<CharacteristicKey, string>> = {
    brawn: 'Also raises soak. Its rating at character creation adds to wound threshold.',
    willpower: 'Its rating at character creation adds to strain threshold.',
};

const FALLBACK_NAMES: Record<CharacteristicKey, string> = {
    brawn: 'Brawn', agility: 'Agility', intellect: 'Intellect', cunning: 'Cunning', willpower: 'Willpower', presence: 'Presence',
};

/**
 * The six characteristics in one row above the skills, in the order of the printed sheet. A purchase shows at once in
 * the dice pools below, and hovering a characteristic highlights the skills that use it.
 */
export function CharacteristicStrip({ character, species, definitions, onChange, onHighlight }: {
    character: Character;
    /** Needed to price purchases; without it the values show but can't be changed. */
    species?: Species;
    definitions: readonly Characteristic[];
    onChange: (key: CharacteristicKey, delta: 1 | -1) => void;
    onHighlight: (key: CharacteristicKey | null) => void;
}) {
    return <section aria-label="Characteristics" className="char-strip">
        {CHARACTERISTIC_KEYS.map(key => {
            const definition = definitions.find(item => getCharacteristicKey(item.key) === key);
            return <CharacteristicTile key={key} characteristicKey={key} name={definition?.name ?? FALLBACK_NAMES[key]}
                description={definition?.description} character={character} species={species} onChange={onChange} onHighlight={onHighlight} />;
        })}
    </section>;
}

function CharacteristicTile({ characteristicKey, name, description, character, species, onChange, onHighlight }: {
    characteristicKey: CharacteristicKey; name: string; description?: string; character: Character; species?: Species;
    onChange: (key: CharacteristicKey, delta: 1 | -1) => void; onHighlight: (key: CharacteristicKey | null) => void;
}) {
    const value = character.characteristics[characteristicKey];
    const cyber = value.cybernetics ?? 0;
    const talents = getTalentBonus(character, characteristicKey);
    const increase = species ? planCharacteristicPurchaseChange(character, { key: characteristicKey, delta: 1 }, species) : null;
    const decrease = species ? planCharacteristicPurchaseChange(character, { key: characteristicKey, delta: -1 }, species) : null;
    const breakdown = [
        `species ${value.species}`,
        value.bought && `bought ${value.bought}`,
        talents && `talents +${talents}`,
        value.gear && `gear +${value.gear}`,
        value.cybernetics && `cybernetics +${value.cybernetics}`,
    ].filter(Boolean).join(' · ');

    return <div role="group" aria-label={name} className="char-tile"
        onMouseEnter={() => onHighlight(characteristicKey)} onMouseLeave={() => onHighlight(null)}
        onFocus={() => onHighlight(characteristicKey)}
        // A button that turns disabled after a click loses focus while the pointer is still on the tile.
        onBlur={event => { if (!event.currentTarget.matches(':hover')) onHighlight(null); }}>
        <div className="flex items-center gap-1">
            <Button size="icon" variant="step" className="w-7 h-7" aria-label={'Undo ' + name + ' purchase'}
                title={decrease ? (decrease.ok ? 'Refund ' + -decrease.xpChange + ' XP' : decrease.message) : undefined}
                disabled={!decrease?.ok} onClick={() => onChange(characteristicKey, -1)}><Minus className="w-4 h-4" /></Button>
            <span className="relative">
                <span className={cyber ? 'char-medallion char-medallion-cyber' : 'char-medallion'} aria-label={name + ' total'}>
                    {recalculateTotalCharacteristic(character, characteristicKey)}
                </span>
                {cyber > 0 && <span role="img" aria-label={`${name}: +${cyber} from cybernetics`} title={`+${cyber} from cybernetics`}
                    className="char-cyber-badge"><Cpu className="w-3 h-3" aria-hidden /></span>}
            </span>
            <Button size="icon" variant="step" className="w-7 h-7" aria-label={'Increase ' + name}
                title={increase ? (increase.ok ? 'Costs ' + increase.xpChange + ' XP' : increase.message) : undefined}
                disabled={!increase?.ok} onClick={() => onChange(characteristicKey, 1)}><Plus className="w-4 h-4" /></Button>
        </div>
        <span className="char-banner">{name}</span>
        <p className="flex items-center gap-1 text-xs">
            {!increase ? <span className="hint">—</span>
                : increase.ok ? <span className="hint">Next: {increase.xpChange} XP</span>
                    : increase.code === 'insufficient-xp' ? <span className="error-text" title={increase.message}>Not enough XP</span>
                        : <span className="hint" title={increase.message}>Maximum</span>}
            <InfoToggle topic={name} wide>
                <span className="font-semibold">{name}</span>
                {description && <FormattedDescription description={description} />}
                <span className="hint">Rating: {breakdown}.</span>
                {RAISES[characteristicKey] && <span>{RAISES[characteristicKey]}</span>}
            </InfoToggle>
        </p>
    </div>;
}
