import {
    useMemo,
    useRef,
    useLayoutEffect,
    useState,
    useCallback,
} from 'react';
import { Specialization } from '@/types/specialization';
import { storedTalent } from '@/types/character';
import { Talent } from '@/types/talent';
import { useCharacterStore } from '@/stores/characterStore';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { getTalentPurchaseCounts, getTalentPurchaseQuote, getTalentRefund } from '@/domain/character/talents';
import { Check, Sparkles } from 'lucide-react';

/**
 * How a talent is used, from OggDude's ActivationValue. Everything but a passive talent is active: the character
 * triggers it as an action, a maneuver or an incidental.
 */
const ACTIVATIONS: Record<string, { label: string; active: boolean }> = {
    taPassive: { label: 'Passive', active: false },
    taAction: { label: 'Active (Action)', active: true },
    taManeuver: { label: 'Active (Maneuver)', active: true },
    taIncidental: { label: 'Active (Incidental)', active: true },
    taIncidentalOOT: { label: 'Active (Incidental, out of turn)', active: true },
};

export function talentActivation(talent: Talent): { label: string; active: boolean } {
    return ACTIVATIONS[talent.activationValue ?? 'taPassive'] ?? ACTIVATIONS.taPassive;
}

/**
 * The description as the card shows it. Force talents open with "Force talent.", which the card's star badge and
 * activation line already say, so the card leaves it out. The stored text, and anything exported from it, keeps it.
 */
export function talentCardDescription(talent: Talent): string {
    return talent.forceTalent ? talent.description.replace(/^\s*Force talent\.\s*/i, '') : talent.description;
}

function formatRomanRank(rank: number): string {
    const numerals: [number, string][] = [
        [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
    ];
    let result = '';
    for (const [value, numeral] of numerals) {
        result += numeral.repeat(Math.floor(rank / value));
        rank %= value;
    }
    return result;
}

// Represents a connector line between two talent boxes
interface Line {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

interface TalentSheetProps {
    specialization: Specialization;
    talents: Talent[];
    /** Free ranks of ranked talents from the species, counted with the purchased ones. */
    speciesRanks?: ReadonlyMap<string, number>;
}

export default function TalentSheet({ specialization, talents, speciesRanks }: TalentSheetProps) {
    const specKey = specialization.key;
    const rows = specialization.talentRows;
    const cols = useMemo(
        () => Math.max(...rows.map((r) => r.talents.length)),
        [rows]
    );
    const containerRef = useRef<HTMLDivElement>(null);
    const boxRefs = useRef<Array<Array<HTMLDivElement | null>>>([]);
    const [lines, setLines] = useState<Line[]>([]);
    // The columns follow the window and the text follows the font, so the links are measured again whenever the sheet changes size.
    const [resizes, setResizes] = useState(0);
    useLayoutEffect(() => {
        if (!containerRef.current) return;
        const observer = new ResizeObserver(() => setResizes(count => count + 1));
        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);
    const [saleError, setSaleError] = useState<{ specializationKey: string; message: string } | null>(null);
    const { character, updateCharacter } = useCharacterStore();
    const purchaseCounts = useMemo(() => {
        const counts = new Map(getTalentPurchaseCounts(character.talents));
        speciesRanks?.forEach((ranks, key) => counts.set(key, (counts.get(key) ?? 0) + ranks));
        return counts;
    }, [character.talents, speciesRanks]);

    // Check if a talent at [row, col] has been purchased
    const hasPurchased = useCallback(
        (row: number, col: number) => {
            const specTalents = character.talents.find(
                (s) => s.specializationKey === specKey
            );
            return specTalents?.talents.some(
                (t) => t.row === row && t.col === col
            ) ?? false;
        },
        [character.talents, specKey]
    );

    // Check if a talent at [row, col] is unlocked (available to buy)
    const isAvailable = useCallback(
        (row: number, col: number) => {
            if (!character.specializations.includes(specialization.key)) {
                return false; // Selected specialization not purchased
            }

            if (row === 0) {
                return true;
            }

            // Use the Direction type for keys
            type DirectionKey = keyof typeof specialization.talentRows[number]['directions'][number];
            const neighbors: [number, number, DirectionKey][] = [
                [row - 1, col, 'down'],
                [row, col - 1, 'right'],
                [row, col + 1, 'left'],
                [row + 1, col, 'up'],
            ];

            return neighbors.some(([r, c, dir]) => {
                if (r < 0 || r >= rows.length) return false;
                const rowObj = rows[r];
                if (c < 0 || c >= rowObj.directions.length) return false;
                // Check directional flag
                if (!rowObj.directions[c][dir]) return false;
                return hasPurchased(r, c);
            });
        },
        [rows, hasPurchased, specialization]
    );

    // Purchase a talent: update character store and add XP cost
    const buyTalent = useCallback(
        (row: number, col: number) => {
            // A click can arrive before another XP update has rendered.
            const current = useCharacterStore.getState().character;
            const newStored: storedTalent = { key: rows[row].talents[col], row, col };
            const quote = getTalentPurchaseQuote(current, specialization, newStored);
            if (!quote.ok || !quote.canAfford || !current.specializations.includes(specKey)
                || current.talents.some(sheet => sheet.specializationKey === specKey
                    && sheet.talents.some(talent => talent.row === row && talent.col === col))) return;

            // Clone and update the talents array
            const existing = [...current.talents];
            const idx = existing.findIndex(
                (s) => s.specializationKey === specKey
            );

            if (idx >= 0) {
                const bucket = existing[idx];
                existing[idx] = {
                    ...bucket,
                    talents: [...bucket.talents, newStored],
                };
            } else {
                existing.push({ specializationKey: specKey, talents: [newStored] });
            }

            // Update character with added talent and XP
            updateCharacter({
                talents: existing,
                experience: {
                    ...current.experience,
                    usedExperience: current.experience.usedExperience + quote.cost,
                },
            });
        },
        [rows, specKey, specialization, updateCharacter]
    );

    // Sell a talent: remove from character store
    // Has some mind-fuckery logic, so extra comments
    const sellTalent = useCallback(
        (row: number, col: number) => {
            const current = useCharacterStore.getState().character;
            // Clone existing talents for this specialization
            const existing = [...current.talents];
            const specIndex = existing.findIndex(
                (s) => s.specializationKey === specKey
            );
            if (specIndex < 0) return;

            // Original purchased talents
            const bucket = existing[specIndex];
            const originalTalents = bucket.talents;
            if (!originalTalents.some(talent => talent.row === row && talent.col === col)) return;

            // Remove the directly sold talent
            let updatedTalents = originalTalents.filter(
                (t) => !(t.row === row && t.col === col)
            );

            // Build a set of purchased coords for connectivity
            const purchasedSet = new Set(updatedTalents.map((t) => `${t.row},${t.col}`));

            // BFS from any talent in row 0
            const queue: [number, number][] = [];
            updatedTalents.forEach((t) => {
                if (t.row === 0) queue.push([t.row, t.col]);
            });

            const reachable = new Set<string>();
            while (queue.length > 0) {
                const [r, c] = queue.shift()!;
                const keyRC = `${r},${c}`;
                if (reachable.has(keyRC) || !rows[r]?.talents?.[c]) continue;
                reachable.add(keyRC);

                // Traverse connections
                const dirs = rows[r].directions?.[c] ?? {};
                Object.entries(dirs).forEach(([dir, on]) => {
                    if (!on) return;
                    let nr = r, nc = c;
                    switch (dir) {
                        case 'down': nr++; break;
                        case 'up': nr--; break;
                        case 'left': nc--; break;
                        case 'right': nc++; break;
                    }
                    const neighKey = `${nr},${nc}`;
                    if (purchasedSet.has(neighKey) && !reachable.has(neighKey)) {
                        queue.push([nr, nc]);
                    }
                });
            }

            // Filter out orphaned talents (not reachable)
            const finalTalents = updatedTalents.filter((t) => reachable.has(`${t.row},${t.col}`));

            // Determine which talents were removed (either sold or orphaned)
            const finalKeys = new Set(finalTalents.map((t) => `${t.row},${t.col}`));
            const removedTalents = originalTalents.filter(
                (t) => !finalKeys.has(`${t.row},${t.col}`)
            );

            const refund = getTalentRefund(specialization, removedTalents);
            if (!refund.ok) {
                setSaleError({ specializationKey: specKey, message: refund.message });
                return;
            }
            const spent = current.experience.usedExperience - refund.xp;
            if (!Number.isSafeInteger(spent) || spent < 0) {
                setSaleError({ specializationKey: specKey, message: 'The talent refund would exceed spent XP.' });
                return;
            }

            // Update the bucket and character with refund
            if (finalTalents.length > 0) {
                existing[specIndex] = { ...bucket, talents: finalTalents };
            } else {
                // Remove the specialization entirely if no talents remain
                existing.splice(specIndex, 1);
            }

            updateCharacter({
                talents: existing,
                experience: {
                    ...current.experience,
                    usedExperience: spent,
                },
            });
        },
        [specKey, rows, specialization, updateCharacter]
    );

    // Measure visible cards, not the grid cells stretched to the tallest card.
    useLayoutEffect(() => {
        if (!containerRef.current) return;

        const newLines: Line[] = [];
        const containerRect = containerRef.current.getBoundingClientRect();
        const boxRects = rows.map((row, rowIdx) => row.talents.map((_, colIdx) =>
            boxRefs.current[rowIdx]?.[colIdx]?.getBoundingClientRect()
        ));
        const rowConnectionYs = boxRects.map(rects => {
            const visible = rects.filter(rect => rect !== undefined);
            if (!visible.length) return undefined;
            const shortest = visible.reduce((shortest, rect) => rect.height < shortest.height ? rect : shortest);
            // Top-aligned cards all contain the shortest card's centre height.
            return shortest.top + shortest.height / 2 - containerRect.top;
        });

        rows.forEach((row, rowIdx) => {
            row.directions.forEach((dirs, colIdx) => {
                const fromRect = boxRects[rowIdx]?.[colIdx];
                if (!fromRect) return;

                Object.entries(dirs).forEach(([dir, on]) => {
                    if (!on) return;

                    let toRow = rowIdx;
                    let toCol = colIdx;
                    switch (dir) {
                        case 'down':
                            toRow++;
                            break;
                        case 'up':
                            toRow--;
                            break;
                        case 'left':
                            toCol--;
                            break;
                        case 'right':
                            toCol++;
                            break;
                        default:
                            return;
                    }

                    const toRect = boxRects[toRow]?.[toCol];
                    if (!toRect) return;

                    if (dir === 'left' || dir === 'right') {
                        const y = rowConnectionYs[rowIdx]!;
                        newLines.push({
                            x1: (dir === 'right' ? fromRect.right : fromRect.left) - containerRect.left,
                            y1: y,
                            x2: (dir === 'right' ? toRect.left : toRect.right) - containerRect.left,
                            y2: y,
                        });
                    } else {
                        newLines.push({
                            x1: fromRect.left + fromRect.width / 2 - containerRect.left,
                            y1: (dir === 'down' ? fromRect.bottom : fromRect.top) - containerRect.top,
                            x2: toRect.left + toRect.width / 2 - containerRect.left,
                            y2: (dir === 'down' ? toRect.top : toRect.bottom) - containerRect.top,
                        });
                    }
                });
            });
        });

        setLines(newLines);
    }, [rows, cols, talents, resizes]);

    //Render
    return (<>
        {saleError?.specializationKey === specKey && <p role="alert" className="error-text">{saleError.message}</p>}
        <div className="talent-sheet" ref={containerRef}>
            <div
                className="talent-grid"
                style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gridAutoRows: 'minmax(100px, auto)',
                }}
            >
                {rows.map((row, rowIdx) => {
                    boxRefs.current[rowIdx] = boxRefs.current[rowIdx] || [];

                    return row.talents.map((talentKey, colIdx) => {
                        const talent =
                            talents.find((t) => t.key === talentKey);
                        // Keep the grid slot when a dataset omits a talent definition.
                        if (!talent) return <div key={`${rowIdx}-${colIdx}`} className="cell" />;

                        const purchased = hasPurchased(rowIdx, colIdx);
                        const available = isAvailable(rowIdx, colIdx);
                        const quote = getTalentPurchaseQuote(character, specialization, { key: talentKey, row: rowIdx, col: colIdx });
                        const priceLabel = quote.ok ? `${quote.cost} XP` : 'XP cost unavailable';
                        const unaffordable = !purchased && quote.ok && !quote.canAfford;
                        const disabled = !available || !quote.ok || unaffordable;
                        const ranks = talent.ranked ? purchaseCounts.get(talent.key) ?? 0 : 0;
                        const rankSummary = ranks > 0 ? `${ranks} ${ranks === 1 ? 'rank' : 'ranks'} from your species and specializations` : undefined;
                        const statusDescription = quote.ok ? (unaffordable ? 'Not enough XP' : undefined) : quote.message;
                        const activation = talentActivation(talent);
                        const kind = [talent.forceTalent && 'Force talent', activation.label].filter(Boolean).join(', ');
                        const accessibleDescription = [kind, rankSummary, statusDescription].filter(Boolean).join('. ') || undefined;

                        let actionTitle: string | undefined;
                        if (!quote.ok) actionTitle = quote.message;
                        else if (purchased) actionTitle = `Sell ${talent.name}`;
                        else if (!available) actionTitle = `${talent.name} is not unlocked`;
                        else if (!unaffordable) actionTitle = `Purchase ${talent.name} for ${priceLabel}`;

                        return (
                            <div
                                key={`${rowIdx}-${colIdx}`}
                                className="cell"
                            >
                                <div
                                    ref={(el: HTMLDivElement | null) => {
                                        boxRefs.current[rowIdx][colIdx] = el;
                                    }}
                                    className={`talent-box ${activation.active ? 'active' : ''} ${!available || !quote.ok ? 'unavailable' : ''} ${unaffordable ? 'unaffordable' : ''} ${purchased ? 'purchased' : ''}`}
                                >
                                    {/* Cover the card with a native toggle; formatted paragraphs stay outside the button. */}
                                    <button
                                        type="button"
                                        className="talent-toggle"
                                        aria-label={`${talent.name} (${priceLabel}, row ${rowIdx + 1}, column ${colIdx + 1})`}
                                        aria-pressed={purchased}
                                        aria-description={accessibleDescription}
                                        disabled={disabled}
                                        title={actionTitle}
                                        onClick={() => {
                                            setSaleError(null);
                                            if (purchased) sellTalent(rowIdx, colIdx);
                                            else buyTalent(rowIdx, colIdx);
                                        }}
                                    />
                                    {talent.forceTalent && <span className="talent-force" aria-hidden="true">
                                        <Sparkles className="w-4 h-4" />
                                    </span>}
                                    <div className="talent-head">
                                        <span className="talent-check" aria-hidden="true">{purchased && <Check className="w-3 h-3" strokeWidth={4} />}</span>
                                        <span className="talent-name">{talent.name}</span>
                                        {ranks > 0 && <span className="talent-rank" title={rankSummary} aria-hidden="true">{formatRomanRank(ranks)}</span>}
                                    </div>
                                    <div className="talent-activation" aria-hidden="true">
                                        {talent.forceTalent ? 'Force · ' : ''}{activation.label}
                                    </div>
                                    <div className="talent-desc">
                                        <FormattedDescription description={talentCardDescription(talent)} />
                                    </div>
                                    <div className="talent-cost-tab" aria-hidden="true">
                                        {quote.ok ? `Cost: ${quote.cost}` : priceLabel}
                                    </div>
                                </div>
                            </div>
                        );
                    });
                })}
            </div>

            <svg className="connectors">
                {lines.map((line, idx) => (
                    <line
                        key={idx}
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                    />
                ))}
            </svg>
        </div>
    </>);
}
