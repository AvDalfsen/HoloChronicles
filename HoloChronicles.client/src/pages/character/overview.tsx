import { useState, type FormEvent } from 'react';
import { useCharacterStore } from '@/stores/characterStore';
import { getExperienceSummary } from '@/domain/character/experience';
import { Button } from '@/components/ui/button';

export default function Overview() {
    const character = useCharacterStore(state => state.character);
    const grantExperience = useCharacterStore(state => state.grantExperience);
    const [amount, setAmount] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const xp = getExperienceSummary(character);
    const { speciesRanks, startingRanks, purchasedRanks } = character.experience.experienceRanks;

    const addExperience = (event: FormEvent) => {
        event.preventDefault();
        const result = grantExperience(Number(amount));
        setMessage(result.ok ? null : result.message);
        if (result.ok) setAmount('');
    };

    return (
        <div className="p-6 space-y-6">
            <h1 className="text-3xl font-bold">Overview</h1>
            <section aria-label="Experience" className="space-y-2">
                <h2 className="text-xl font-semibold">Experience</h2>
                <p className="text-sm text-muted-foreground">
                    Starting XP {speciesRanks + startingRanks} (species {speciesRanks}, Obligation or Duty {startingRanks}); earned XP {purchasedRanks}; spent {xp.spent}; available {xp.available}.
                </p>
                <p className="text-sm text-muted-foreground">
                    Starting XP comes from your species and from Obligation or Duty. XP added here counts as earned XP.
                </p>
            </section>
            <form onSubmit={addExperience} className="flex items-end gap-2">
                <label className="flex flex-col text-sm">
                    Add XP
                    <input type="number" inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)}
                        className="border rounded px-2 py-1 w-28" />
                </label>
                <Button type="submit">Add</Button>
            </form>
            {message && <p role="alert" className="text-destructive">{message}</p>}
        </div>
    );
}
