import { useCallback, useEffect, useRef, useState } from 'react';
import { Dices, Minus, Plus } from 'lucide-react';
import { InfoToggle, Section } from '@/components/character/detailCard';
import { Die, SymbolIcon } from '@/components/dice/die';
import { Button } from '@/components/ui/button';
import { BookList } from '@/components/ui/bookList';
import { getSkillDicePool } from '@/domain/character/skills';
import { createPool, getRollResult, listDice, type DieSymbol } from '@/domain/dice/dice';
import {
    buildCraftedItem, CRAFT_CATEGORIES, effectText, getCraftingBalance, getCraftingChecks, getEffectChoice, getEffectLimit, getSkillChoices, getTemplateKind,
    improvementText, isGood, NO_RESULTS, usesForceDice, type CraftingCheck,
} from '@/domain/equipment/crafting';
import type { EquipmentDefinitions } from '@/domain/equipment/definitions';
import { NO_PARTS } from '@/domain/equipment/itemStats';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { sourceBookPages } from '@/lib/sourceBooks';
import { useArrowKeys } from '@/lib/useArrowKeys';
import { useDiceStore } from '@/stores/diceStore';
import type { Character } from '@/types/character';
import type { CraftedEffect, CraftedItem, CraftImprovement, CraftingResults, CraftTemplate, OwnedItem } from '@/types/equipment';
import { getSuitableAttachments } from './attachmentPicker';
import { creditsText, ItemStats, rarityText, type ChangeEquipment } from './itemInfo';

/** What is being made. It stays while the player looks at another page. */
export interface CraftDraft {
    crafted: CraftedItem;
    name: string;
    /** The item that is being changed, instead of making a new one. */
    replaces?: string;
}

export const newDraft = (templateKey: string): CraftDraft => ({ crafted: { templateKey, effects: [], results: NO_RESULTS }, name: '' });
export const draftOf = (item: OwnedItem): CraftDraft => ({ crafted: item.crafted!, name: item.name ?? '', replaces: item.id });

interface CraftProps {
    definitions: EquipmentDefinitions;
    character: Character;
    draft: CraftDraft | null;
    onDraft: (draft: CraftDraft | null) => void;
    onChange: ChangeEquipment;
    /** The finished item, by id. */
    onFinished: (id: string) => void;
}

/** What can be made on the left, and the workbench on the right. */
export function CraftTab(props: CraftProps) {
    const { definitions, draft, onDraft } = props;
    const [category, setCategory] = useState<string | null>(null);
    const tableRef = useRef<HTMLTableElement>(null);
    const selectedKey = draft?.crafted.templateKey ?? null;
    const select = useCallback((key: string) => onDraft(newDraft(key)), [onDraft]);
    useArrowKeys(tableRef, selectedKey, select);
    const templates = [...definitions.templates.values()].filter(template => template.tempType in CRAFT_CATEGORIES && getTemplateKind(template))
        .sort((a, b) => a.name.localeCompare(b.name));
    const template = definitions.templates.get(selectedKey ?? '');
    return <div className="page-split">
        <div className="panel split-list">
            <div className="flex flex-wrap gap-1 p-2 border-b" role="group" aria-label="What to make">
                {Object.entries(CRAFT_CATEGORIES).map(([key, name]) => <button key={key} type="button" aria-pressed={category === key}
                    className={category === key ? 'chip chip-include' : 'chip chip-off'} onClick={() => setCategory(category === key ? null : key)}>{name}</button>)}
            </div>
            <div className="overflow-auto flex-1 min-h-0">
                <table ref={tableRef} className="data-table" aria-label="What you can make">
                    <thead className="table-header"><tr>
                        <th className="table-cell w-[46%]">Name</th>
                        <th className="table-cell-small" title="How many difficulty dice">Difficulty</th>
                        <th className="table-cell-small">Materials</th>
                        <th className="table-cell-small">Rarity</th>
                        <th className="table-cell-small">Time</th>
                    </tr></thead>
                    {Object.entries(CRAFT_CATEGORIES).filter(([key]) => !category || key === category).map(([key, name]) => <tbody key={key}>
                        <tr className="table-group-row"><td colSpan={5} className="px-4 py-1 text-xs font-semibold hint">{name}</td></tr>
                        {templates.filter(item => item.tempType === key).map(item => <tr key={item.key} data-key={item.key} onClick={() => { if (item.key !== selectedKey) select(item.key); }}
                            className={`table-row ${item.key === selectedKey ? 'table-row-selected' : ''}`}>
                            <td className="table-cell font-medium">{item.name}</td>
                            <td className="table-cell-small tabular-nums">{[...new Set(getCraftingChecks(item, props.character.schematics).map(check => check.difficulty))].join('/')}</td>
                            <td className="table-cell-small tabular-nums">{(item.materialCost ?? 0).toLocaleString('en')}</td>
                            <td className="table-cell-small tabular-nums">{rarityText({ rarity: item.materialRarity, restricted: item.materialRestricted })}</td>
                            <td className="table-cell-small tabular-nums">{item.timeHours ?? 0} h</td>
                        </tr>)}
                    </tbody>)}
                </table>
            </div>
        </div>
        {draft && template ? <Workbench key={draft.replaces ?? template.key} {...props} draft={draft} template={template} /> : <div className="card split-detail split-empty hint">
            Pick what to make in the table. Then roll the check, or fill in what you rolled at the table, and spend the symbols on improvements and flaws.
        </div>}
    </div>;
}

function Workbench({ definitions, character, draft, template, onDraft, onChange, onFinished }: CraftProps & { draft: CraftDraft; template: CraftTemplate }) {
    const [error, setError] = useState<string | null>(null);
    const { crafted } = draft;
    const change = (changes: Partial<CraftedItem>) => {
        setError(null);
        onDraft({ ...draft, crafted: { ...crafted, ...changes } });
    };
    const result = buildCraftedItem(crafted, definitions)!;
    const balance = getCraftingBalance(crafted.effects, crafted.results, definitions);
    const improvements = [...definitions.improvements.values()].filter(improvement => improvement.tempType === template.tempType)
        .sort((a, b) => a.name.localeCompare(b.name));
    const skills = getSkillChoices(template.templateSkill, definitions);
    const unpicked = crafted.effects.filter(effect => {
        const improvement = definitions.improvements.get(effect.key);
        return improvement && getEffectChoice(improvement, definitions) && !effect.choice;
    }).length + (skills && !crafted.skillKey ? 1 : 0);

    const setEffect = (effect: CraftedEffect) => {
        const isKnown = crafted.effects.some(({ key }) => key === effect.key);
        const effects = isKnown ? crafted.effects.map(old => old.key === effect.key ? effect : old) : [...crafted.effects, effect];
        change({ effects: effects.filter(({ count }) => count > 0) });
    };
    const finish = (price: number) => {
        const done = onChange({ type: 'craft', crafted, name: draft.name, price, replaces: draft.replaces });
        if (done.ok) onFinished(done.id);
        else setError(done.message);
    };
    const attachments = getSuitableAttachments(result.kind, result.definition, NO_PARTS, definitions).filter(({ hp }) => (hp ?? 0) <= 1);
    const effectList = (title: string, items: CraftImprovement[], none: string) => <Section title={title}>
        {items.length === 0 && <p className="hint text-sm">{none}</p>}
        <ul>{items.map(improvement => <Effect key={improvement.key} improvement={improvement} effect={crafted.effects.find(({ key }) => key === improvement.key)}
            definitions={definitions} attachments={attachments} onChange={setEffect} />)}</ul>
    </Section>;

    return <div aria-label="Workbench" className="card split-detail">
        <header className="space-y-1">
            <h2 className="card-title">{draft.replaces ? `Change ${draft.name || template.name}` : template.name}</h2>
            <p className="text-sm hint">{[CRAFT_CATEGORIES[template.tempType], `materials ${creditsText(template.materialCost ?? 0)}`,
                `rarity ${rarityText({ rarity: template.materialRarity, restricted: template.materialRestricted })}`, `${template.timeHours ?? 0} hours`].join(' · ')}</p>
            {/* Most only ask for a description of the finished item, which has its own field here. */}
            {template.description && !/please enter/i.test(template.description) && <FormattedDescription description={template.description} />}
        </header>

        {/* With everything that was picked below. */}
        <ItemStats kind={result.kind} definition={result.definition} parts={NO_PARTS} definitions={definitions}
            brawn={character.characteristics.brawn.total} forceRating={character.forceRating} />

        <Section title="The check">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
                {getCraftingChecks(template, character.schematics).map(check => <CheckRow key={check.skillKey} check={check} template={template} definitions={definitions}
                    character={character} onResults={results => change({ results })} />)}
            </div>
            <Results results={crafted.results} withForce={usesForceDice(template)} onChange={results => change({ results })} />
        </Section>

        {skills && <label className="flex flex-col gap-1 text-xs hint">Made for which skill
            <select className="input max-w-72" value={crafted.skillKey ?? ''} onChange={event => change({ skillKey: event.target.value || undefined })}>
                <option value="">Choose a skill</option>
                {skills.map(skill => <option key={skill.key} value={skill.key}>{skill.name}</option>)}
            </select>
        </label>}

        <div className="effect-columns">
            {effectList('Improvements', improvements.filter(isGood), 'There are none for this.')}
            {effectList('Flaws', improvements.filter(improvement => !isGood(improvement)), 'There are none for this.')}
        </div>

        <Section title="Finishing touches">
            <div className="grid sm:grid-cols-[2fr_1fr] gap-3">
                <label className="flex flex-col gap-1 text-xs hint">Your name for it
                    <input type="text" className="input" placeholder={template.name} value={draft.name} onChange={event => onDraft({ ...draft, name: event.target.value })} /></label>
                <label className="flex flex-col gap-1 text-xs hint">What it's worth, in credits
                    <input type="number" min={0} className="input" placeholder={String(result.definition.price ?? 0)} value={crafted.price ?? ''}
                        onChange={event => change({ price: event.target.value === '' ? undefined : Math.max(0, Math.round(Number(event.target.value))) })} /></label>
                <label className="flex flex-col gap-1 text-xs hint sm:col-span-2">Description
                    <textarea rows={2} className="input" value={crafted.description ?? ''} onChange={event => change({ description: event.target.value || undefined })} /></label>
            </div>
        </Section>
        {(template.sources?.length ?? 0) > 0 && <Section title="Sources"><BookList books={template.sources!.map(sourceBookPages)} /></Section>}

        <div className="crafting-balance">
            <Balance left={balance.left} results={crafted.results} />
            {balance.overspent && <span className="error-text">You spend more than you rolled.</span>}
            {unpicked > 0 && <span className="todo">{unpicked} {unpicked === 1 ? 'choice' : 'choices'} left to make</span>}
            {error && <span role="alert" className="error-text">{error}</span>}
            <span className="ml-auto flex flex-wrap gap-2">
                {draft.replaces
                    ? <Button size="sm" onClick={() => finish(0)}>Save changes</Button>
                    : <>
                        <Button size="sm" disabled={result.cost > character.credits && !character.unlimitedExperience}
                            title={result.cost > character.credits ? `You have ${creditsText(character.credits)}` : undefined}
                            onClick={() => finish(result.cost)}>Make {result.copies > 1 && `${result.copies} `}for {creditsText(result.cost)}</Button>
                        {result.cost > 0 && <Button size="sm" variant="outline" onClick={() => finish(0)}>Make for free</Button>}
                    </>}
            </span>
        </div>
    </div>;
}

/** The dice for one of the skills. A roll in the app fills in the results. */
function CheckRow({ check, template, definitions, character, onResults }: {
    check: CraftingCheck; template: CraftTemplate; definitions: EquipmentDefinitions; character: Character; onResults: (results: CraftingResults) => void;
}) {
    const openRoll = useDiceStore(state => state.openRoll);
    const lastRoll = useDiceStore(state => state.rolling ? undefined : state.history[0]);
    // Only a roll that's made from here counts, not one from before.
    const waitingSince = useRef<number | null>(null);
    const [outcome, setOutcome] = useState<string | null>(null);
    const skill = definitions.skills.get(check.skillKey);
    const label = `${skill?.name ?? check.skillKey}: ${template.name}`;
    const report = useRef(onResults);
    report.current = onResults;
    useEffect(() => {
        if (!lastRoll || waitingSince.current === null || lastRoll.id <= waitingSince.current || lastRoll.label !== label) return;
        waitingSince.current = lastRoll.id;
        const rolled = getRollResult(lastRoll.dice);
        report.current({ advantage: rolled.advantage - rolled.threat, triumph: rolled.triumph, despair: rolled.despair, light: rolled.light, dark: rolled.dark });
        setOutcome(rolled.success > rolled.failure ? 'The check succeeded.' : 'The check failed, so there is no item, unless your GM says otherwise.');
    }, [lastRoll, label]);
    const dice = skill && getSkillDicePool(character, skill);
    if (!skill || !dice?.ok) return <p className="text-sm">{skill?.name ?? check.skillKey}, {check.difficulty} difficulty</p>;
    const pool = createPool({
        proficiency: dice.proficiency, ability: dice.ability, difficulty: check.difficulty, force: usesForceDice(template) ? character.forceRating : 0,
    });
    return <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{skill.name}</span>
        <span className="flex items-center gap-1 text-xl">{listDice(pool).map((type, index) => <Die key={index} type={type} />)}</span>
        <Button size="sm" variant="outline" aria-label={`Roll ${label}`} onClick={() => {
            waitingSince.current = useDiceStore.getState().history[0]?.id ?? 0;
            openRoll({ label, pool });
        }}><Dices aria-hidden /> Roll</Button>
        {outcome && <span role="status" className="hint">{outcome}</span>}
    </div>;
}

function Results({ results, withForce, onChange }: { results: CraftingResults; withForce: boolean; onChange: (results: CraftingResults) => void }) {
    const steps: { label: string; symbol: DieSymbol; value: number; set: (value: number) => CraftingResults; min?: number }[] = [
        { label: results.advantage < 0 ? 'Threat' : 'Advantage', symbol: results.advantage < 0 ? 'threat' : 'advantage', value: results.advantage, set: advantage => ({ ...results, advantage }), min: -20 },
        { label: 'Triumph', symbol: 'triumph', value: results.triumph, set: triumph => ({ ...results, triumph }) },
        { label: 'Despair', symbol: 'despair', value: results.despair, set: despair => ({ ...results, despair }) },
        ...(withForce ? [
            { label: 'Light side', symbol: 'light' as const, value: results.light, set: (light: number) => ({ ...results, light }) },
            { label: 'Dark side', symbol: 'dark' as const, value: results.dark, set: (dark: number) => ({ ...results, dark }) },
        ] : []),
    ];
    return <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="hint flex items-center gap-1.5">What you rolled
            <InfoToggle topic="what you rolled">Rolling here fills this in. You can also set it yourself, for a roll with real dice. Below zero, advantage becomes threat.</InfoToggle></span>
        {steps.map(({ label, symbol, value, set, min = 0 }) => <span key={symbol} role="group" aria-label={label} className="flex items-center gap-1.5">
            <Button size="icon" variant="step" className="w-6 h-6" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(set(value - 1))}><Minus className="w-3.5 h-3.5" /></Button>
            <span className="tabular-nums min-w-4 text-center font-semibold">{Math.abs(value)}</span>
            <Button size="icon" variant="step" className="w-6 h-6" aria-label={`More ${label}`} disabled={value >= 20} onClick={() => onChange(set(value + 1))}><Plus className="w-3.5 h-3.5" /></Button>
            <SymbolIcon symbol={symbol} className="w-4 h-4" /> {label}
        </span>)}
    </div>;
}

const SYMBOL_NAMES = { advantage: 'advantage', threat: 'threat', triumph: 'Triumph', despair: 'Despair', light: 'light side', dark: 'dark side' } as const;

function Balance({ left, results }: { left: Record<keyof typeof SYMBOL_NAMES, number>; results: CraftingResults }) {
    // Nothing was rolled and nothing spent: there's nothing to say about it.
    const rolled = { advantage: results.advantage > 0, threat: results.advantage < 0, triumph: results.triumph > 0, despair: results.despair > 0, light: results.light > 0, dark: results.dark > 0 };
    const shown = (Object.keys(SYMBOL_NAMES) as (keyof typeof SYMBOL_NAMES)[]).filter(symbol => rolled[symbol] || left[symbol] !== 0);
    if (!shown.length) return <span className="hint">Nothing to spend yet</span>;
    return <span className="flex flex-wrap items-center gap-x-3" role="group" aria-label="Left to spend"><span className="hint">Left to spend</span>
        {shown.map(symbol => <span key={symbol} className={`symbol-cost font-semibold ${left[symbol] < 0 ? 'error-text' : ''}`} title={`${left[symbol]} ${SYMBOL_NAMES[symbol]}`}>
            {left[symbol]} <SymbolIcon symbol={symbol} className="w-4 h-4" /><span className="sr-only">{SYMBOL_NAMES[symbol]}</span></span>)}
    </span>;
}

/** What an effect costs, in any one of these ways. */
function Cost({ improvement }: { improvement: CraftImprovement }) {
    const { costAdvThr = 0, costTriDes = 0, costLightDark = 0 } = improvement;
    const ways: [number, DieSymbol][] = ([
        [costAdvThr, costAdvThr > 0 ? 'advantage' : 'threat'], [costTriDes, costTriDes > 0 ? 'triumph' : 'despair'], [costLightDark, costLightDark > 0 ? 'light' : 'dark'],
    ] as [number, DieSymbol][]).filter(([cost]) => cost !== 0);
    return <span className="text-xs hint whitespace-nowrap">{ways.map(([cost, symbol], index) => <span key={symbol} className="symbol-cost">
        {index > 0 && <span className="px-1">or</span>}{Math.abs(cost)} <SymbolIcon symbol={symbol} className="w-3.5 h-3.5" /><span className="sr-only">{symbol}</span></span>)}</span>;
}

function Effect({ improvement, effect, definitions, attachments, onChange }: {
    improvement: CraftImprovement; effect: CraftedEffect | undefined; definitions: EquipmentDefinitions; attachments: readonly { key: string; name: string }[];
    onChange: (effect: CraftedEffect) => void;
}) {
    const count = effect?.count ?? 0;
    const limit = getEffectLimit(improvement, definitions);
    const choice = count > 0 ? getEffectChoice(improvement, definitions) : null;
    const set = (changes: Partial<CraftedEffect>) => onChange({ key: improvement.key, count, choice: effect?.choice, ...changes });
    const options = choice?.type === 'skill' ? choice.skills : choice?.type === 'attachment' ? attachments : null;
    const label = choice?.type === 'skill' ? 'Which skill' : choice?.type === 'attachment' ? 'Which attachment' : choice?.label;
    return <li className={count ? 'effect effect-picked' : 'effect'}>
        <span className="flex items-center gap-1 pt-0.5">
            <Button size="icon" variant="step" className="w-6 h-6" aria-label={`Less ${improvement.name}`} disabled={count < 1} onClick={() => set({ count: count - 1 })}><Minus className="w-3.5 h-3.5" /></Button>
            <span className="tabular-nums w-4 text-center" aria-label={`${improvement.name} picked`}>{count}</span>
            <Button size="icon" variant="step" className="w-6 h-6" aria-label={`More ${improvement.name}`} disabled={count >= limit} onClick={() => set({ count: count + 1 })}><Plus className="w-3.5 h-3.5" /></Button>
        </span>
        <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="font-medium">{improvement.name}</span><Cost improvement={improvement} /></div>
            <div className="text-xs hint"><FormattedDescription description={improvementText(improvement, count) || effectText(improvement.mods?.[0]?.miscDesc ?? '', Math.max(1, count))} /></div>
            {choice && (options
                ? <select className="input w-full py-1" aria-label={`${label} for ${improvement.name}`} value={effect?.choice ?? ''} onChange={event => set({ choice: event.target.value || undefined })}>
                    <option value="">{label}?</option>
                    {options.map(option => <option key={option.key} value={option.key}>{option.name}</option>)}
                </select>
                : <input type="text" className="input w-full py-1" aria-label={`${label} for ${improvement.name}`} placeholder={`${label}?`} value={effect?.choice ?? ''}
                    onChange={event => set({ choice: event.target.value || undefined })} />)}
        </div>
    </li>;
}
