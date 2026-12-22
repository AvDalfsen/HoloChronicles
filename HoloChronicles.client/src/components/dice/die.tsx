import type { FunctionComponent, SVGProps } from 'react';
import D6 from '@/assets/swrpg-icons/SVG/d6.svg?react';
import D8 from '@/assets/swrpg-icons/SVG/d8.svg?react';
import D12 from '@/assets/swrpg-icons/SVG/d12.svg?react';
import Success from '@/assets/swrpg-icons/SVG/swrpg-success.svg?react';
import Failure from '@/assets/swrpg-icons/SVG/swrpg-failure.svg?react';
import Advantage from '@/assets/swrpg-icons/SVG/swrpg-advantage.svg?react';
import Threat from '@/assets/swrpg-icons/SVG/swrpg-threat.svg?react';
import Triumph from '@/assets/swrpg-icons/SVG/swrpg-triumph.svg?react';
import Despair from '@/assets/swrpg-icons/SVG/swrpg-despair.svg?react';
import type { DieFace, DieSymbol, DieType } from '@/domain/dice/dice';

type Svg = FunctionComponent<SVGProps<SVGSVGElement>>;

const SHAPES: Record<DieType, Svg> = {
    boost: D6, setback: D6, ability: D8, difficulty: D8, proficiency: D12, challenge: D12, force: D12,
};

const LightSide: Svg = props => <svg viewBox="0 0 32 32" {...props}><circle cx="16" cy="16" r="10" fill="#fff" stroke="#000" strokeWidth="4" /></svg>;
const DarkSide: Svg = props => <svg viewBox="0 0 32 32" {...props}><circle cx="16" cy="16" r="12" fill="#000" stroke="#fff" strokeWidth="1.5" /></svg>;

const SYMBOLS: Record<DieSymbol, Svg> = {
    success: Success, advantage: Advantage, triumph: Triumph, failure: Failure, threat: Threat, despair: Despair,
    light: LightSide, dark: DarkSide,
};

/** One symbol in the colour of the text around it. Decorative: the text beside it says what it is. */
export function SymbolIcon({ symbol, className }: { symbol: DieSymbol; className?: string }) {
    const Icon = SYMBOLS[symbol];
    return <Icon aria-hidden className={className} fill="currentColor" />;
}

/** A die in its table colour, blank or showing a side. The die colours are in index.css (.die-…). */
export function Die({ type, face = [], className = '' }: { type: DieType; face?: DieFace; className?: string }) {
    const Shape = SHAPES[type];
    return <span aria-hidden className={`die die-${type} ${className}`}>
        <Shape className="die-shape" />
        <span className={face.length > 1 ? 'die-symbols die-symbols-two' : 'die-symbols'}>
            {face.map((symbol, index) => <SymbolIcon key={index} symbol={symbol} />)}
        </span>
    </span>;
}
