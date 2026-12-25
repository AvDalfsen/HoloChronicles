import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { BookList } from '@/components/ui/bookList';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { sourceBookPages, splitPageReferences } from '@/lib/sourceBooks';

/** Room left between the box and the window's edge. */
const EDGE = 12;

interface Placement {
    above: boolean;
    /** Open towards the left, when the box would run past the window's right edge. */
    leftwards: boolean;
    maxHeight?: number;
}

/**
 * Opens the box below its button when its text fits there, otherwise on the side with more room, and never taller than
 * that room, so opening it never makes the page scroll. Only text too long for either side scrolls inside the box.
 */
function placeBeside(button: HTMLElement, box: HTMLElement): Placement {
    const rect = button.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - EDGE;
    const above = rect.top - EDGE;
    const height = box.scrollHeight;
    const goAbove = height > below && above > below;
    return {
        above: goAbove,
        leftwards: rect.left + box.offsetWidth + EDGE > window.innerWidth,
        maxHeight: Math.max(120, goAbove ? above : below),
    };
}

/**
 * A button that shows extra text in a floating box. Hovering or focusing the button shows the box at once, a click keeps
 * it open for touch screens, and Escape closes it. The box covers nothing important and moves nothing.
 */
export function HoverTip({ label, buttonClassName, button, align = 'start', wide = false, children }: {
    label: string; buttonClassName: string; button: ReactNode; align?: 'start' | 'end';
    /** For long text such as a skill's description: a wider box. */
    wide?: boolean;
    children: ReactNode;
}) {
    const [hovered, setHovered] = useState(false);
    const [pinned, setPinned] = useState(false);
    const [placement, setPlacement] = useState<Placement>({ above: false, leftwards: false });
    const buttonRef = useRef<HTMLButtonElement>(null);
    const boxRef = useRef<HTMLSpanElement>(null);
    const id = useId();
    const open = hovered || pinned;
    // Measured before the browser paints, so the box never shows in the wrong place first.
    useLayoutEffect(() => {
        if (!open) {
            setPlacement({ above: false, leftwards: false });
            return;
        }
        if (buttonRef.current && boxRef.current) setPlacement(placeBeside(buttonRef.current, boxRef.current));
    }, [open]);
    const classes = ['info-popover', (align === 'end' || placement.leftwards) && 'info-popover-end', wide && 'info-popover-wide',
        placement.above && 'info-popover-above'];
    return <span className="relative inline-flex" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        <button ref={buttonRef} type="button" className={buttonClassName} aria-label={label} aria-expanded={pinned}
            aria-describedby={open ? id : undefined} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}
            onClick={() => setPinned(!pinned)} onKeyDown={event => { if (event.key === 'Escape') { setPinned(false); setHovered(false); } }}>
            {button}
        </button>
        {open && <span ref={boxRef} id={id} role="tooltip" className={classes.filter(Boolean).join(' ')} style={{ maxHeight: placement.maxHeight }}>
            {children}
        </span>}
    </span>;
}

/**
 * Background a new player may want and an experienced one can skip, behind a small info button. Constraints a player
 * must know stay visible in the page instead.
 */
export function InfoToggle({ topic, align, wide, children }: { topic: string; align?: 'start' | 'end'; wide?: boolean; children: ReactNode }) {
    return <HoverTip label={`About ${topic}`} buttonClassName="info-toggle" align={align} wide={wide} button={<Info className="w-3.5 h-3.5" aria-hidden />}>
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

/** The last parts of a detail card: the description, and the books it comes from. */
export function BackgroundAndSources({ description, sources = [] }: { description: string; sources?: readonly string[] }) {
    // OggDude's own descriptions only name the books, which the list of sources does too.
    const { before, after } = splitPageReferences(description);
    const background = sources.length > 0 ? [before, after].filter(Boolean).join('[P]') : description;
    return <>
        {background && <Section title="Background"><FormattedDescription description={background} /></Section>}
        {sources.length > 0 && <Section title="Sources"><BookList books={sources.map(sourceBookPages)} /></Section>}
    </>;
}

export interface StatTile {
    label: string;
    value: ReactNode;
    /** A small line under the value, such as how a threshold is worked out. */
    note?: string;
}

/** How many free ranks are still to pick, or that all of them are. */
export function FreeRanksLeft({ remaining, total }: { remaining: number; total: number }) {
    return remaining > 0
        ? <p className="todo">{remaining} of {total} free {total === 1 ? 'rank' : 'ranks'} left to pick</p>
        : <p className="text-sm hint">All {total} free ranks picked</p>;
}

/** The key numbers of a choice, side by side across the top of its detail card. */
export function StatStrip({ label, tiles, columns }: { label: string; tiles: StatTile[]; columns: number }) {
    return <dl className="grid gap-1.5 text-center" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} aria-label={label}>
        {tiles.map(tile => <div key={tile.label} className="stat-tile" title={tile.note}>
            <dt className="stat-label">{tile.label}</dt>
            <dd className="text-lg font-semibold leading-tight">{tile.value}</dd>
            {tile.note && <dd className="text-xs hint">{tile.note}</dd>}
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
