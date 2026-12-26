import { useState, type FormEvent } from 'react';
import { useCharacterStore } from '@/stores/characterStore';
import { addCredits } from '@/domain/character/credits';
import { getExperienceSummary } from '@/domain/character/experience';
import { Button } from '@/components/ui/button';

export default function Overview() {
    const character = useCharacterStore(state => state.character);
    const updateCharacter = useCharacterStore(state => state.updateCharacter);
    const grantExperience = useCharacterStore(state => state.grantExperience);
    const xp = getExperienceSummary(character);
    const { speciesRanks, startingRanks, purchasedRanks } = character.experience.experienceRanks;

    return (
        <div className="page space-y-6">
            <h1 className="page-title">Overview</h1>
            <section aria-label="Experience" className="space-y-2">
                <h2 className="subheading">Experience</h2>
                <p className="text-sm hint">
                    Starting XP {speciesRanks + startingRanks} (species {speciesRanks}, Obligation or Duty {startingRanks}); earned XP {purchasedRanks}; spent {xp.spent}; available {xp.available}.
                </p>
                <p className="text-sm hint">
                    Starting XP comes from your species and from Obligation or Duty. XP added here counts as earned XP.
                </p>
                <AddForm label="Add XP" onAdd={grantExperience} />
            </section>
            <section aria-label="Credits" className="space-y-2">
                <h2 className="subheading">Credits</h2>
                <p className="text-sm hint">
                    You have {character.credits.toLocaleString('en')}. Use a minus to take some away, such as -200.
                </p>
                <AddForm label="Add credits" onAdd={amount => {
                    const result = addCredits(useCharacterStore.getState().character, amount);
                    if (result.ok) updateCharacter({ credits: result.character.credits });
                    return result;
                }} />
            </section>
        </div>
    );
}

/** An amount to add. It stays in the field when it can't be added, with the reason below it. */
function AddForm({ label, onAdd }: { label: string; onAdd: (amount: number) => { ok: true } | { ok: false; message: string } }) {
    const [amount, setAmount] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const add = (event: FormEvent) => {
        event.preventDefault();
        const result = onAdd(Number(amount));
        setMessage(result.ok ? null : result.message);
        if (result.ok) setAmount('');
    };
    return <>
        <form onSubmit={add} className="flex items-end gap-2">
            <label className="flex flex-col text-sm">
                {label}
                <input type="number" inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)}
                    className="input w-28" />
            </label>
            <Button type="submit">Add</Button>
        </form>
        {message && <p role="alert" className="error-text">{message}</p>}
    </>;
}
