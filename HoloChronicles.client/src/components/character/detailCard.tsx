import { useId, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

/**
 * A button that shows extra text in a floating box. Hovering or focusing the button shows the box at once, a click keeps
 * it open for touch screens, and Escape closes it. The box covers nothing important and moves nothing.
 */
export function HoverTip({ label, buttonClassName, button, align = 'start', children }: {
    label: string; buttonClassName: string; button: ReactNode; align?: 'start' | 'end'; children: ReactNode;
}) {
    const [hovered, setHovered] = useState(false);
    const [pinned, setPinned] = useState(false);
    const id = useId();
    const open = hovered || pinned;
    return <span className="relative inline-flex" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        <button type="button" className={buttonClassName} aria-label={label} aria-expanded={pinned}
            aria-describedby={open ? id : undefined} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}
            onClick={() => setPinned(!pinned)} onKeyDown={event => { if (event.key === 'Escape') { setPinned(false); setHovered(false); } }}>
            {button}
        </button>
        {open && <span id={id} role="tooltip" className={align === 'end' ? 'info-popover info-popover-end' : 'info-popover'}>{children}</span>}
    </span>;
}

/**
 * Background a new player may want and an experienced one can skip, behind a small info button. Constraints a player
 * must know stay visible in the page instead.
 */
export function InfoToggle({ topic, align, children }: { topic: string; align?: 'start' | 'end'; children: ReactNode }) {
    return <HoverTip label={`About ${topic}`} buttonClassName="info-toggle" align={align} button={<Info className="w-3.5 h-3.5" aria-hidden />}>
        {children}
    </HoverTip>;
}

/**
 * A titled part of a detail card, such as Skills or Background. Its title names it for screen readers; `help` adds an
 * info button with optional background.
 */
export function Section({ title, help, children }: { title: string; help?: ReactNode; children: ReactNode }) {
    return <section aria-label={title} className="space-y-2">
        <h3 className="section-title flex items-center gap-1.5">
            {title}
            {help && <InfoToggle topic={title}>{help}</InfoToggle>}
        </h3>
        {children}
    </section>;
}

export interface StatTile {
    label: string;
    value: ReactNode;
    /** A small line under the value, such as how a threshold is worked out. */
    note?: string;
}

/** The key numbers of a choice, side by side across the top of its detail card. */
export function StatStrip({ label, tiles, columns }: { label: string; tiles: StatTile[]; columns: number }) {
    return <dl className="grid gap-1.5 text-center items-start" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} aria-label={label}>
        {tiles.map(tile => <div key={tile.label} className="stat-tile" title={tile.note}>
            <dt className="stat-label">{tile.label}</dt>
            <dd className="text-lg font-semibold leading-tight">{tile.value}</dd>
            {tile.note && <dd className="text-[10px] hint">{tile.note}</dd>}
        </div>)}
    </dl>;
}

export interface Change {
    text: string;
    gain: boolean;
}

export function signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
}

/** What switching to the choice on screen would change, compared with the character's current one. */
export function Comparison({ label, currentName, changes, sameText }: { label: string; currentName: string; changes: Change[]; sameText: string }) {
    return <section aria-label={label} className="callout space-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide hint">Compared with {currentName}</h3>
        {changes.length === 0
            ? <p className="text-sm hint">{sameText}</p>
            : <ul className="flex flex-wrap gap-1 text-xs">{changes.map(change => <li key={change.text}
                className={change.gain ? 'change-gain' : 'change-loss'}>
                {change.text}</li>)}</ul>}
    </section>;
}
