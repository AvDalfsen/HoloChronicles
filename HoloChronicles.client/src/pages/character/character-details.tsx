import { useId } from 'react';
import { Section } from '@/components/character/detailCard';
import { PortraitEditor } from '@/components/character/portraitEditor';
import { SPECIES_API_KEY, SPECIES_CACHE_KEY, useCachedData } from '@/pages/utils/fetcher';
import { useCharacterStore } from '@/stores/characterStore';
import type { CharacterDetails as Details } from '@/types/character';
import type { Species } from '@/types/species';

const APPEARANCE = [
    ['gender', 'Gender'],
    ['age', 'Age'],
    ['height', 'Height'],
    ['build', 'Build'],
    ['hair', 'Hair'],
    ['eyes', 'Eyes'],
] as const satisfies readonly (readonly [keyof Details, string])[];

/** Who the character is. No rule depends on any of it. */
export default function CharacterDetails() {
    const character = useCharacterStore(state => state.character);
    const updateCharacter = useCharacterStore(state => state.updateCharacter);
    // Only for the picture of the species, so the page doesn't wait for it.
    const { data: species } = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const detail = (key: keyof Details) => ({
        value: character.details?.[key] ?? '',
        onChange: (value: string) => updateCharacter({ details: { ...character.details, [key]: value } }),
    });

    return (
        <div className="page mx-auto max-w-[80rem]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h1 className="page-title">Character Details</h1>
                <p className="hint text-sm">Everything here is optional and saved as you type.</p>
            </div>
            <div className="details-columns">
                <div className="card space-y-6">
                    <Section title="Character">
                        <div className="flex gap-4">
                            <PortraitEditor species={species?.find(item => item.key === character.species)} />
                            <div className="flex-1 min-w-0 space-y-3">
                                <Field label="Name" placeholder="New character" value={character.name}
                                    onChange={name => updateCharacter({ name })} />
                                <Field label="Player name" {...detail('playerName')} />
                                <Field label="Campaign" {...detail('campaign')} />
                                <Field label="Short description" rows={2} hint="Shown in the list of characters."
                                    value={character.description ?? ''} onChange={description => updateCharacter({ description })} />
                            </div>
                        </div>
                    </Section>
                    <Section title="Appearance">
                        <div className="grid grid-cols-3 gap-3">
                            {APPEARANCE.map(([key, label]) => <Field key={key} label={label} {...detail(key)} />)}
                            <Field label="Other notable features" wide rows={3} {...detail('otherFeatures')} />
                        </div>
                    </Section>
                </div>
                <div className="card details-biography">
                    <Section title="Biography">
                        <textarea aria-label="Biography" rows={16} maxLength={20000} value={character.background}
                            onChange={event => updateCharacter({ background: event.target.value })} className="input w-full" />
                    </Section>
                </div>
            </div>
        </div>
    );
}

/** A labelled text field, or a text area when it has `rows`. */
function Field({ label, hint, value, onChange, rows, wide = false, placeholder }: {
    label: string;
    hint?: string;
    value: string;
    onChange: (value: string) => void;
    rows?: number;
    /** Across all columns. */
    wide?: boolean;
    placeholder?: string;
}) {
    const id = useId();
    const shared = {
        id, value, placeholder, className: 'input w-full',
        'aria-describedby': hint ? `${id}-hint` : undefined,
        onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    };
    return <div className={`space-y-1 ${wide ? 'col-span-full' : ''}`}>
        <label htmlFor={id} className="text-sm">{label}</label>
        {rows ? <textarea rows={rows} maxLength={500} {...shared} /> : <input type="text" maxLength={100} {...shared} />}
        {hint && <p id={`${id}-hint`} className="hint text-xs">{hint}</p>}
    </div>;
}
