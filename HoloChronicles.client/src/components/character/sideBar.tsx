import { Link, useLocation } from 'react-router-dom';
import { useCharacterStore } from '@/stores/characterStore';
import { getExperienceSummary } from '@/domain/character/experience';
import { getStartingSpecializationKey } from '@/domain/character/specializationSelections';

export default function Sidebar() {
    const character = useCharacterStore(state => state.character);
    const updateCharacter = useCharacterStore(state => state.updateCharacter);
    const experience = getExperienceSummary(character);
    const hasStartingSpecialization = Boolean(character.career && getStartingSpecializationKey(character));

    const { pathname } = useLocation();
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
                                className={`sidebar-link ${pathname === link.to ? 'sidebar-link-current' : ''}`}
                                aria-current={pathname === link.to ? 'page' : undefined}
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
                </div>
            )}
        </aside>
    );
}
