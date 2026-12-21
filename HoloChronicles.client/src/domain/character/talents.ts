import type { Character, SpecializationTalents, storedTalent } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import { getExperienceSummary } from './experience';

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
        const position = `${talent.row}:${talent.col}`;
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
