import type { Character, SpecializationTalents, storedTalent } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import { getExperienceSummary } from './experience';

export type TalentPosition = Pick<storedTalent, 'row' | 'col'>;

export interface TalentChange extends TalentPosition {
    type: 'purchase' | 'sell';
}

export type TalentChangeResult =
    /** A sale also removes the talents that lose their last connection to the first row. */
    | { ok: true; character: Character; xpChange: number; removedTalents: readonly storedTalent[] }
    | { ok: false; code: 'invalid-choice' | 'invalid-character' | 'missing-definition' | 'invalid-definition' | 'insufficient-xp'; message: string };

const reject = (code: Extract<TalentChangeResult, { ok: false }>['code'], message: string): TalentChangeResult => ({ ok: false, code, message });

/** The way to each neighbour in the tree, and the direction in which that neighbour points back. */
const NEIGHBOURS = [
    { direction: 'down', back: 'up', row: 1, col: 0 },
    { direction: 'up', back: 'down', row: -1, col: 0 },
    { direction: 'left', back: 'right', row: 0, col: -1 },
    { direction: 'right', back: 'left', row: 0, col: 1 },
] as const;

const positionKey = ({ row, col }: TalentPosition) => `${row}:${col}`;

function getPurchasedTalents(character: Character, specializationKey: string): readonly storedTalent[] {
    return character.talents.find(sheet => sheet.specializationKey === specializationKey)?.talents ?? [];
}

export function isTalentPurchased(character: Character, specializationKey: string, { row, col }: TalentPosition): boolean {
    return getPurchasedTalents(character, specializationKey).some(talent => talent.row === row && talent.col === col);
}

/** Whether the tree leads to this talent: it's in the first row, or a purchased neighbour links to it. */
export function isTalentAvailable(character: Character, specialization: Specialization, { row, col }: TalentPosition): boolean {
    if (!character.specializations.includes(specialization.key)) return false;
    if (row === 0) return true;
    return NEIGHBOURS.some(step => {
        const neighbour = { row: row + step.row, col: col + step.col };
        return !!specialization.talentRows[neighbour.row]?.directions?.[neighbour.col]?.[step.back]
            && isTalentPurchased(character, specialization.key, neighbour);
    });
}

/** The talents that can still be reached from a purchased talent in the first row. */
function keepConnectedTalents(specialization: Specialization, talents: readonly storedTalent[]): storedTalent[] {
    const purchased = new Set(talents.map(positionKey));
    const reached = new Set<string>();
    const queue: TalentPosition[] = talents.filter(talent => talent.row === 0);
    for (let position = queue.shift(); position; position = queue.shift()) {
        const { row, col } = position;
        const definition = specialization.talentRows[row];
        if (reached.has(positionKey(position)) || !definition?.talents?.[col]) continue;
        reached.add(positionKey(position));
        for (const step of NEIGHBOURS) {
            const neighbour = { row: row + step.row, col: col + step.col };
            if (definition.directions?.[col]?.[step.direction] && purchased.has(positionKey(neighbour))) queue.push(neighbour);
        }
    }
    return talents.filter(talent => reached.has(positionKey(talent)));
}

function resolveTalentPrice(specialization: Specialization, { key, row, col }: storedTalent) {
    if (!Number.isSafeInteger(row) || row < 0 || !Number.isSafeInteger(col) || col < 0) {
        return { ok: false as const, code: 'invalid-character' as const, message: 'The talent has an invalid tree position.' };
    }
    const definition = specialization.talentRows?.[row];
    if (!key || definition?.talents?.[col] !== key) {
        return { ok: false as const, code: 'missing-definition' as const, message: `The talent ${key} does not match its position in ${specialization.name} in the current dataset.` };
    }
    const cost = definition.cost;
    if (typeof cost !== 'number' || !Number.isSafeInteger(cost) || cost < 0) {
        return { ok: false as const, code: 'invalid-definition' as const, message: `Row ${row + 1} of ${specialization.name} needs a valid XP cost in the dataset.` };
    }
    return { ok: true as const, cost };
}

export function getTalentPurchaseQuote(character: Character, specialization: Specialization, talent: storedTalent) {
    const price = resolveTalentPrice(specialization, talent);
    if (!price.ok) return price;
    const { total, spent, available } = getExperienceSummary(character);
    const canAfford = [total, spent].every(value => Number.isSafeInteger(value) && value >= 0)
        && (price.cost === 0 || available >= price.cost);
    return { ...price, canAfford };
}

/** Refund paid occurrences at their current dataset price. */
export function getTalentRefund(specialization: Specialization, talents: readonly storedTalent[]) {
    const positions = new Set<string>();
    const refunds: { talentKey: string; xp: number }[] = [];
    let xp = 0;
    for (const talent of talents) {
        const position = positionKey(talent);
        if (positions.has(position)) {
            return { ok: false as const, code: 'invalid-character' as const, message: 'The removed talents have a duplicate position.' };
        }
        const price = resolveTalentPrice(specialization, talent);
        if (!price.ok) return price;
        const cost = talent.free ? 0 : price.cost;
        if (!Number.isSafeInteger(xp + cost)) {
            return { ok: false as const, code: 'invalid-character' as const, message: 'The talent refund exceeds the supported XP range.' };
        }
        positions.add(position);
        refunds.push({ talentKey: talent.key, xp: cost });
        xp += cost;
    }
    return { ok: true as const, xp, refunds };
}

/** Plan buying or selling one talent in a specialization tree. Nothing is mutated. */
export function planTalentChange(character: Character, { type, row, col }: TalentChange, specialization: Specialization): TalentChangeResult {
    const purchased = getPurchasedTalents(character, specialization.key);
    const owned = isTalentPurchased(character, specialization.key, { row, col });
    let talents: readonly storedTalent[];
    let removedTalents: readonly storedTalent[] = [];
    let xpChange: number;

    if (type === 'purchase') {
        if (owned) return reject('invalid-choice', 'This talent is already purchased.');
        const talent: storedTalent = { key: specialization.talentRows[row]?.talents[col] ?? '', row, col };
        const quote = getTalentPurchaseQuote(character, specialization, talent);
        if (!quote.ok) return quote;
        if (!isTalentAvailable(character, specialization, talent)) return reject('invalid-choice', 'This talent is not connected to a purchased talent.');
        if (!quote.canAfford) return reject('insufficient-xp', 'Not enough XP to buy this talent.');
        talents = [...purchased, talent];
        xpChange = quote.cost;
    } else {
        if (!owned) return reject('invalid-choice', 'This talent is not purchased.');
        talents = keepConnectedTalents(specialization, purchased.filter(talent => talent.row !== row || talent.col !== col));
        removedTalents = purchased.filter(talent => !talents.includes(talent));
        const refund = getTalentRefund(specialization, removedTalents);
        if (!refund.ok) return refund;
        xpChange = -refund.xp;
    }

    const usedExperience = character.experience.usedExperience + xpChange;
    if (!Number.isSafeInteger(usedExperience) || usedExperience < 0) return reject('invalid-character', 'The talent refund would exceed spent XP.');
    const sheet = { specializationKey: specialization.key, talents: [...talents] };
    const index = character.talents.findIndex(item => item.specializationKey === specialization.key);
    const next: Character = {
        ...character,
        // A tree without purchases has no sheet.
        talents: index < 0 ? [...character.talents, sheet]
            : character.talents.flatMap((item, i) => i !== index ? [item] : talents.length ? [{ ...item, ...sheet }] : []),
        experience: { ...character.experience, usedExperience },
    };
    return { ok: true, character: { ...next, xp: getExperienceSummary(next).available }, xpChange, removedTalents };
}

/** Count recorded purchases by talent key across every specialization tree. */
export function getTalentPurchaseCounts(talentSheets: readonly SpecializationTalents[]): ReadonlyMap<string, number> {
    const counts = new Map<string, number>();
    for (const sheet of talentSheets) {
        for (const talent of sheet.talents) {
            counts.set(talent.key, (counts.get(talent.key) ?? 0) + 1);
        }
    }
    return counts;
}
