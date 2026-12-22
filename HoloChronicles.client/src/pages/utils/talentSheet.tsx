import {
    useMemo,
    useRef,
    useLayoutEffect,
    useState,
} from 'react';
import { Specialization } from '@/types/specialization';
import { Talent } from '@/types/talent';
import { useCharacterStore } from '@/stores/characterStore';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { getTalentPurchaseCounts, getTalentPurchaseQuote, isTalentAvailable, isTalentPurchased } from '@/domain/character/talents';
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
    const [changeError, setChangeError] = useState<{ specializationKey: string; message: string } | null>(null);
    const { character, changeTalent } = useCharacterStore();
    const purchaseCounts = useMemo(() => {
        const counts = new Map(getTalentPurchaseCounts(character.talents));
        speciesRanks?.forEach((ranks, key) => counts.set(key, (counts.get(key) ?? 0) + ranks));
        return counts;
    }, [character.talents, speciesRanks]);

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
        {changeError?.specializationKey === specKey && <p role="alert" className="error-text">{changeError.message}</p>}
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

                        const position = { row: rowIdx, col: colIdx };
                        const purchased = isTalentPurchased(character, specKey, position);
                        const available = isTalentAvailable(character, specialization, position);
                        const quote = getTalentPurchaseQuote(character, specialization, { key: talentKey, ...position });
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
                                            const result = changeTalent({ type: purchased ? 'sell' : 'purchase', ...position }, specialization);
                                            setChangeError(result.ok ? null : { specializationKey: specKey, message: result.message });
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
