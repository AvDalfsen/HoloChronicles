import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Minus, Plus } from 'lucide-react';
import type { Characteristic } from '@/types/characteristic';
import type { Character, CharacteristicKey } from '@/types/character';
import type { Skill } from '@/types/skill';
import type { Species } from '@/types/species';
import { useCharacterStore } from '@/stores/characterStore';
import { planCharacteristicPurchaseChange } from '@/domain/character/characteristics';
import { CHARACTERISTIC_KEYS, deriveCharacteristicStats, getCharacteristicKey } from '@/domain/character/derivedStats';
import { getExperienceSummary } from '@/domain/character/experience';
import { getCharacterSpecies } from '@/domain/character/species';
import { InfoToggle, StatStrip } from '@/components/character/detailCard';
import { CyberBox } from '@/components/character/cyberBox';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import {
    useCachedData,
    CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY,
    SKILLS_API_KEY, SKILLS_CACHE_KEY,
    SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';

/** What else a characteristic raises, besides the dice pools of its skills. */
const RAISES: Partial<Record<CharacteristicKey, string>> = {
    brawn: 'Also raises wound threshold and soak.',
    willpower: 'Also raises strain threshold.',
};

export default function Characteristics() {
    const character = useCharacterStore(state => state.character);
    const adjustCharacteristicPurchase = useCharacterStore(state => state.adjustCharacteristicPurchase);
    const [actionError, setActionError] = useState<string | null>(null);
    const definitions = useCachedData<Characteristic[]>(CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY);
    const speciesData = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);

    if (definitions.loading || speciesData.loading || skills.loading) return <p>Loading…</p>;
    if (definitions.error || speciesData.error) {
        return <p role="alert" className="error-text">{definitions.error || speciesData.error}</p>;
    }
    const species = speciesData.data && getCharacterSpecies(character, speciesData.data);
    if (!definitions.data || !species) {
        return <p role="alert">The characteristic or selected species definitions are missing. No edits have been applied.</p>;
    }

    const view = deriveCharacteristicStats(character, species);
    const changePurchase = (key: CharacteristicKey, delta: 1 | -1) => {
        const result = adjustCharacteristicPurchase(key, delta, species);
        setActionError(result.ok ? null : result.message);
    };

    return (
        <div className="page">
            <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <h1 className="page-title flex items-center gap-2">
                    Characteristics
                    <InfoToggle topic="buying characteristics">
                        <span>Raising a characteristic costs 10 XP times the new rating: going from 2 to 3 costs 30 XP. No characteristic
                            can be bought above 5.</span>
                        <span>After creation, the Dedication talents and cybernetics can raise a characteristic to 6 or, even one step
                            further, to 7.</span>
                        <span>The minus button undoes the highest bought rank and refunds what it cost.</span>
                        <span>A characteristic sets the dice for every skill that uses it, so one point here improves several skills at
                            once. That is why it is usually worth spending on characteristics first.</span>
                    </InfoToggle>
                </h1>
                <p className="text-sm"><span className="font-semibold">{getExperienceSummary(character).available}</span> XP available</p>
            </header>
            <p className="callout text-sm">Characteristics can only be bought with XP during character creation. After that, they
                only change through talents such as Dedication.</p>
            {actionError && <p role="alert" className="error-text">{actionError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
                {sheetOrder(definitions.data).map(definition => {
                    const key = getCharacteristicKey(definition.key);
                    if (!key) {
                        return <p role="alert" key={definition.key ?? definition.name}>Unknown characteristic: {definition.key ?? definition.name}</p>;
                    }
                    return <CharacteristicCard key={definition.key} definition={definition} characteristicKey={key} character={character}
                        total={view.characteristics[key].total} species={species} skills={skills.data ?? []} onChange={changePurchase} />;
                })}
            </div>
            <StatStrip label="Derived values" columns={3} tiles={[
                { label: 'Wound threshold', value: view.wounds.threshold, note: 'species + Brawn' },
                { label: 'Strain threshold', value: view.strain.threshold, note: 'species + Willpower' },
                { label: 'Soak', value: view.soak, note: 'Brawn, plus armor and talents' },
            ]} />
        </div>
    );
}

/** The order of the printed character sheet: Brawn, Agility, Intellect, Cunning, Willpower, Presence. */
function sheetOrder(definitions: readonly Characteristic[]): Characteristic[] {
    const position = (definition: Characteristic) => {
        const key = getCharacteristicKey(definition.key);
        return key ? CHARACTERISTIC_KEYS.indexOf(key) : CHARACTERISTIC_KEYS.length;
    };
    return [...definitions].sort((a, b) => position(a) - position(b));
}

function CharacteristicCard({ definition, characteristicKey, character, total, species, skills, onChange }: {
    definition: Characteristic; characteristicKey: CharacteristicKey; character: Character; total: number; species: Species;
    skills: readonly Skill[]; onChange: (key: CharacteristicKey, delta: 1 | -1) => void;
}) {
    const name = definition.name ?? characteristicKey;
    const value = character.characteristics[characteristicKey];
    const increase = planCharacteristicPurchaseChange(character, { key: characteristicKey, delta: 1 }, species);
    const decrease = planCharacteristicPurchaseChange(character, { key: characteristicKey, delta: -1 }, species);
    const breakdown = [
        `species ${value.species}`,
        value.bought && `bought ${value.bought}`,
        value.gear && `gear +${value.gear}`,
        value.cybernetics && `cybernetics +${value.cybernetics}`,
    ].filter(Boolean).join(' · ');
    const usedBy = skills.filter(skill => getCharacteristicKey(skill.charKey) === characteristicKey)
        .map(skill => skill.name).sort((a, b) => a.localeCompare(b));

    return <section aria-label={name} className="characteristic-card gap-2">
        <div className="flex items-center gap-1.5">
            <h2 className="subheading">{name}</h2>
            {definition.description && <InfoToggle topic={name}><FormattedDescription description={definition.description} /></InfoToggle>}
        </div>
        <div className="flex items-center gap-3">
            <Button size="icon" variant="outline" aria-label={'Undo ' + name + ' purchase'}
                title={decrease.ok ? 'Refund ' + -decrease.xpChange + ' XP' : decrease.message}
                disabled={!decrease.ok} onClick={() => onChange(characteristicKey, -1)}><Minus /></Button>
            <span className="text-4xl font-semibold w-12 text-center tabular-nums" aria-label={name + ' total'}>{total}</span>
            <Button size="icon" variant="outline" aria-label={'Increase ' + name}
                title={increase.ok ? 'Costs ' + increase.xpChange + ' XP' : increase.message}
                disabled={!increase.ok} onClick={() => onChange(characteristicKey, 1)}><Plus /></Button>
        </div>
        <p className={`text-sm ${increase.ok || increase.code !== 'insufficient-xp' ? 'hint' : 'error-text'}`}>
            {increase.ok ? 'Next increase: ' + increase.xpChange + ' XP' : increase.message}
        </p>
        <p className="text-xs hint">{breakdown}</p>
        <p className="flex items-center gap-1.5 text-xs hint"><CyberBox name={name} ranks={value.cybernetics ?? 0} /> Cybernetics</p>
        {RAISES[characteristicKey] && <p className="text-xs">{RAISES[characteristicKey]}</p>}
        {usedBy.length > 0 && <p className="text-xs hint"><span className="font-medium">Skills:</span> {usedBy.join(', ')}</p>}
    </section>;
}
