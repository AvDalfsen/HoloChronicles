import D6 from '@/assets/swrpg-icons/SVG/d6.svg?react';
import D8 from '@/assets/swrpg-icons/SVG/d8.svg?react';
import D12 from '@/assets/swrpg-icons/SVG/d12.svg?react';
import Success from '@/assets/swrpg-icons/SVG/swrpg-success.svg?react';
import Failure from '@/assets/swrpg-icons/SVG/swrpg-failure.svg?react';
import Advantage from '@/assets/swrpg-icons/SVG/swrpg-advantage.svg?react';
import Threat from '@/assets/swrpg-icons/SVG/swrpg-threat.svg?react';
import Triumph from '@/assets/swrpg-icons/SVG/swrpg-triumph.svg?react';
import Despair from '@/assets/swrpg-icons/SVG/swrpg-despair.svg?react';

type IconProps = {
    SvgIcon: React.FunctionComponent<React.SVGProps<SVGSVGElement>>;
    fill?: string;
    size?: number;
};

/** Outlines black dice, which would vanish on a dark card. */
const BLACK_DIE_OUTLINE = '#8A97A6';

const Icon = ({ SvgIcon, fill, size = 24 }: IconProps) => {
    const style: React.CSSProperties = {
        fill: fill ?? 'currentColor',
        stroke: fill === '#000000' ? BLACK_DIE_OUTLINE : 'black',
        strokeWidth: fill === '#000000' ? 1.5 : .1,
        width: size,
        height: size,
        display: 'inline-block',
        verticalAlign: 'text-bottom',
        margin: '0 2px',
    };
    return <SvgIcon style={style} />;
};

export function boostIcon() {
    return <Icon SvgIcon={D6} fill="#A0D9F5" />;
}

export function setbackIcon() {
    return <Icon SvgIcon={D6} fill="#000000" />;
}

export function abilityIcon() {
    return <Icon SvgIcon={D8} fill="#52B849" />;
}

export function proficiencyIcon() {
    return <Icon SvgIcon={D12} fill="#FEE800" />;
}

export function difficultyIcon() {
    return <Icon SvgIcon={D8} fill="#532380" />;
}

export function successIcon() {
    return <Icon SvgIcon={Success} />;
}

export function failureIcon() {
    return <Icon SvgIcon={Failure} />;
}

export function advantageIcon() {
    return <Icon SvgIcon={Advantage} />;
}

export function threatIcon() {
    return <Icon SvgIcon={Threat} />;
}

export function triumphIcon() {
    return <Icon SvgIcon={Triumph} />;
}

export function despairIcon() {
    return <Icon SvgIcon={Despair} />;
}

export function challengeIcon() {
    return <Icon SvgIcon={D12} fill="#E3171F" />;
}

export function forceIcon() {
    return <Icon SvgIcon={D12} fill="#FFFFFF" />;
}

/** Symbols the icon font has no picture for, drawn the way OggDude shows them. */
const Drawn = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <svg viewBox="0 0 24 24" width={24} height={24} role="img" aria-label={label}
        style={{ display: 'inline-block', verticalAlign: 'text-bottom', margin: '0 2px' }}>
        {children}
    </svg>
);

/** A light side Force point: a white circle. */
export function lightSideIcon() {
    return <Drawn label="Light side"><circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#000000" strokeWidth="2" /></Drawn>;
}

/** A dark side Force point: a black circle. */
export function darkSideIcon() {
    return <Drawn label="Dark side"><circle cx="12" cy="12" r="9" fill="#000000" /></Drawn>;
}

/** A Force point of either side: half white, half black. */
export function forcePointIcon() {
    return <Drawn label="Force point">
        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#000000" strokeWidth="2" />
        <path d="M12 4 A8 8 0 0 1 12 20 Z" fill="#000000" />
    </Drawn>;
}

/** Remove a setback die: a setback die with a white bar. */
export function removeSetbackIcon() {
    return <Drawn label="Remove setback">
        <rect x="3" y="3" width="18" height="18" fill="#000000" stroke={BLACK_DIE_OUTLINE} strokeWidth="1.5" />
        <rect x="6" y="10.5" width="12" height="3" fill="#FFFFFF" />
    </Drawn>;
}

/** Restricted item: a red circle with a white bar. */
export function restrictedIcon() {
    return <Drawn label="Restricted">
        <circle cx="12" cy="12" r="10" fill="#E3171F" />
        <rect x="6" y="10.5" width="12" height="3" fill="#FFFFFF" />
    </Drawn>;
}

const diamond = 'M12 2 L21 12 L12 22 L3 12 Z';

/** Add a difficulty die. */
export function addDifficultyIcon() {
    return <Drawn label="Add difficulty">
        <path d={diamond} fill="#532380" />
        <path d="M12 8 V16 M8 12 H16" stroke="#FFFFFF" strokeWidth="2" />
    </Drawn>;
}

/** Upgrade a difficulty die. */
export function upgradeDifficultyIcon() {
    return <Drawn label="Upgrade difficulty">
        <path d={diamond} fill="#532380" />
        <path d="M12 7 L16 13 H8 Z" fill="#FFFFFF" />
    </Drawn>;
}

/** Threat that may be spent (cancel threat): a threat symbol on red. */
export function canThreatIcon() {
    return <Icon SvgIcon={Threat} fill="#E3171F" />;
}
