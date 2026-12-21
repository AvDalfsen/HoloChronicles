import type { Specialization } from '@/types/specialization';
import type { Talent } from '@/types/talent';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { HoverTip } from '@/components/character/detailCard';

const ACTIVATION: Record<string, string> = {
    taPassive: 'Passive',
    taAction: 'Action',
    taManeuver: 'Maneuver',
    taIncidental: 'Incidental',
    taIncidentalOOT: 'Incidental, out of turn',
};

/**
 * A specialization's talent tree at a glance, for choosing between specializations: each row's cost, its talents, and
 * the lines that connect them. Hovering a talent shows what it does. Buying talents happens on the Talents page.
 */
export function TalentTreePreview({ specialization, talents, owned }: {
    specialization: Specialization;
    talents: readonly Talent[];
    /** Positions ("row,col") of the talents the character bought in this tree. */
    owned: ReadonlySet<string>;
}) {
    const rows = specialization.talentRows;
    const columns = Math.max(0, ...rows.map(row => row.talents.length));
    if (columns === 0) return null;
    // Talents sit in odd grid tracks, with a narrow track between them for the connecting lines.
    const template = `2.5rem repeat(${columns - 1}, minmax(0, 1fr) 0.6rem) minmax(0, 1fr)`;
    const items = rows.flatMap((row, r) => {
        const line = 2 * r + 1;
        const cells = [<span key={`cost-${r}`} className="talent-preview-cost" style={{ gridRow: line, gridColumn: 1 }}
            title="XP for each talent in this row">{row.cost ?? ''}</span>];
        row.talents.forEach((key, c) => {
            const talent = talents.find(item => item.key === key);
            const name = talent?.name ?? key;
            const details = [talent?.activationValue && ACTIVATION[talent.activationValue], talent?.ranked && 'Ranked', talent?.forceTalent && 'Force']
                .filter(Boolean).join(' · ');
            cells.push(<div key={`talent-${r}-${c}`} style={{ gridRow: line, gridColumn: 2 + 2 * c }}
                className={owned.has(`${r},${c}`) ? 'talent-preview talent-preview-owned' : 'talent-preview'}>
                <HoverTip label={name} buttonClassName="talent-preview-name" button={name} align={c >= columns / 2 ? 'end' : 'start'}>
                    <span className="font-semibold">{name}</span>
                    {talent?.description ? <FormattedDescription description={talent.description} /> : <span className="hint">No description.</span>}
                </HoverTip>
                {details && <span className="hint text-[10px]">{details}</span>}
            </div>);
            const right = rows[r].directions[c]?.right || rows[r].directions[c + 1]?.left;
            if (right && c + 1 < row.talents.length) {
                cells.push(<span key={`across-${r}-${c}`} aria-hidden className="talent-link-across" style={{ gridRow: line, gridColumn: 3 + 2 * c }} />);
            }
            const down = rows[r].directions[c]?.down || rows[r + 1]?.directions[c]?.up;
            if (down && r + 1 < rows.length) {
                cells.push(<span key={`down-${r}-${c}`} aria-hidden className="talent-link-down" style={{ gridRow: line + 1, gridColumn: 2 + 2 * c }} />);
            }
        });
        return cells;
    });
    return <div className="grid" style={{ gridTemplateColumns: template, gridTemplateRows: `repeat(${rows.length - 1}, auto 0.6rem) auto` }}
        aria-label={`${specialization.name} talent tree`} role="group">
        {items}
    </div>;
}
