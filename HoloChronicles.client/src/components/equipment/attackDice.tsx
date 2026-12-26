import { Dices } from 'lucide-react';
import { Die } from '@/components/dice/die';
import { Button } from '@/components/ui/button';
import { DEFAULT_DIFFICULTY, listDice } from '@/domain/dice/dice';
import type { AttackPool } from '@/domain/equipment/attack';
import { useDiceStore } from '@/stores/diceStore';

/** The dice of an attack, and a button to roll them. */
export function AttackDice({ attack: { pool, short, shortOf }, name }: { attack: AttackPool; name: string }) {
    const openRoll = useDiceStore(state => state.openRoll);
    return <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="flex items-center gap-1 text-xl">{listDice(pool).map((type, index) => <Die key={index} type={type} />)}</span>
        <Button size="sm" variant="outline" aria-label={`Roll ${name}`} onClick={() => openRoll({ label: name, pool: { ...pool, difficulty: DEFAULT_DIFFICULTY + short } })}><Dices aria-hidden /> Roll</Button>
        {short > 0 && <span className="error-text">{shortOf.join(' and ')} {short} too low for it, so attacks are {short} harder.</span>}
    </div>;
}
