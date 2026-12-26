import { Link, useLocation } from 'react-router-dom';
import { useCharacterStore } from '@/stores/characterStore';
import { getExperienceSummary } from '@/domain/character/experience';
import { getStartingSpecializationKey } from '@/domain/character/specializationSelections';
import { getEncumbrance } from '@/domain/equipment/totals';
import { useEquipmentData } from '@/pages/utils/equipmentData';
import { SPECIES_API_KEY, SPECIES_CACHE_KEY, useCachedData } from '@/pages/utils/fetcher';
import type { Character } from '@/types/character';
import type { Species } from '@/types/species';

export default function Sidebar() {
    const character = useCharacterStore(state => state.character);
    const updateCharacter = useCharacterStore(state => state.updateCharacter);
    const experience = getExperienceSummary(character);
    const hasStartingSpecialization = Boolean(character.career && getStartingSpecializationKey(character));

    const { pathname } = useLocation();
    // A page can have its own pages, such as crafting.
    const isCurrent = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
    const links = [
        {
            label: 'Overview',
            to: '/character/build/overview',
            enabled: true,
        },
        {
            label: 'Character Details',
            to: '/character/build/character-details',
            enabled: true,
        },
        {
            label: 'Duty & Obligation',
            to: '/character/build/duty-obligation',
            enabled: true,
        },
        {
            label: 'Species',
            to: '/character/build/species',
            enabled: true,
        },
        {
            label: 'Careers',
            to: '/character/build/careers',
            enabled: true,
        },
        {
            label: 'Specializations',
            to: '/character/build/specializations',
            enabled: Boolean(character?.career),
            reason: 'Please choose a career first',
        },
        {
            label: 'Skills and characteristics',
            to: '/character/build/skills',
            enabled: hasStartingSpecialization,
            reason: 'Please choose a career and specialization first',
        },
        {
            label: 'Talents',
            to: '/character/build/talents',
            enabled: hasStartingSpecialization,
            reason: 'Please choose a career and specialization first',
        },
        {
            label: 'Equipment',
            to: '/character/build/equipment',
            enabled: true,
        },
    ];

    // Shamelessly AI-generated UI stuff
    return (
        <aside className="sidebar">
            <ul className="space-y-0.5 order-2">
                {links.map(link =>
                    link.enabled ? (
                        /* –– enabled: regular <Link> –– */
                        <li key={link.to}>
                            <Link
                                to={link.to}
                                className={`sidebar-link ${isCurrent(link.to) ? 'sidebar-link-current' : ''}`}
                                aria-current={isCurrent(link.to) ? 'page' : undefined}
                            >
                                {link.label}
                            </Link>
                        </li>
                    ) : (
                        /* –– disabled: styled <span> with tooltip –– */
                        <li key={link.to}>
                            <span
                                /* visual */
                                className="sidebar-link-disabled"
                                /* a11y – make it unfocusable & let screen-readers know */
                                tabIndex={-1}
                                aria-disabled="true"
                                /* simple tooltip (fallback) */
                                title={link.reason}
                            >
                                {link.label}
                            </span>
                        </li>
                    )
                )}
            </ul>
            {character && (
                <div className="sidebar-summary order-1 space-y-2">
                    <div className="font-display text-lg font-semibold leading-tight">{character.name || 'New character'}</div>
                    <div className="flex items-baseline gap-2">
                        <span className={`font-display text-3xl font-semibold tabular-nums ${experience.available < 0 ? 'error-text' : 'text-todo'}`}>{experience.available}</span>
                        <span className="text-xs hint">of {experience.total} XP left</span>
                    </div>
                    <label className="flex items-center gap-2 text-xs cursor-pointer" title="Spend more XP than you have, to try out a build">
                        <input type="checkbox" role="switch" className="switch" checked={!!character.unlimitedExperience}
                            onChange={event => updateCharacter({ unlimitedExperience: event.target.checked || undefined })} />
                        Sandbox mode
                    </label>
                    <dl className="grid min-[1200px]:grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums [&_dt]:text-muted-foreground [&>div]:flex [&>div]:justify-between">
                        <div><dt>Wounds</dt><dd>{character.wounds.threshold}</dd></div>
                        <div><dt>Strain</dt><dd>{character.strain.threshold}</dd></div>
                        <div><dt>Soak</dt><dd>{character.soak}</dd></div>
                        <div><dt>Defense</dt><dd>{character.defense.melee}/{character.defense.ranged}</dd></div>
                    </dl>
                    <dl className="grid gap-y-1 text-xs tabular-nums border-t pt-2 [&_dt]:text-muted-foreground [&>div]:flex [&>div]:justify-between">
                        <EncumbranceLine character={character} />
                        <div title="Add credits in Overview"><dt>Credits</dt><dd className={character.credits < 0 ? 'error-text' : ''}>{character.credits.toLocaleString('en')}</dd></div>
                    </dl>
                </div>
            )}
        </aside>
    );
}

/** What the character carries and how much it can carry. Without equipment, there's no need to load the equipment data. */
function EncumbranceLine({ character }: { character: Character }) {
    const { data: definitions } = useEquipmentData(character.equipment.length > 0);
    const { data: species } = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const ownSpecies = species?.find(item => item.key === character.species);
    const isReady = (!character.equipment.length || definitions) && (!character.species || species);
    if (!isReady) return <div><dt>Encumbrance</dt><dd>—</dd></div>;
    const { carried, threshold } = getEncumbrance(character, definitions, ownSpecies);
    const over = carried - threshold;
    return <div title={over > 0 ? `Over the limit by ${over}: that many setback dice on Agility and Brawn checks` : 'What the character carries, and how much it can carry without trouble'}>
        <dt>Encumbrance</dt><dd className={over > 0 ? 'error-text font-medium' : ''}>{carried}/{threshold}</dd>
    </div>;
}
