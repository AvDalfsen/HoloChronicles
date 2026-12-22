import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Dices, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Die, SymbolIcon } from '@/components/dice/die';
import { FACES, getRollResult, poolSize, type DieSymbol, type DieType, type RolledDie } from '@/domain/dice/dice';
import { DiceSoundSettings, DiceTray3d, type DiceTrayHandle } from '@/components/dice/diceTray3d';
import { CUSTOM_ROLL, useDiceStore, type PastRoll } from '@/stores/diceStore';

const DIE_NAMES: Record<DieType, string> = {
    proficiency: 'Proficiency', ability: 'Ability', boost: 'Boost', challenge: 'Challenge', difficulty: 'Difficulty',
    setback: 'Setback', force: 'Force',
};

/** The counters, in pairs: what helps on the left, what works against the character on the right. */
const COUNTERS: DieType[] = ['proficiency', 'challenge', 'ability', 'difficulty', 'boost', 'setback', 'force'];

const DIFFICULTIES = ['Simple', 'Easy', 'Average', 'Hard', 'Daunting', 'Formidable'];

const SYMBOL_NAMES: Record<DieSymbol, [one: string, more: string]> = {
    success: ['success', 'successes'], failure: ['failure', 'failures'],
    advantage: ['advantage', 'advantages'], threat: ['threat', 'threats'],
    triumph: ['Triumph', 'Triumphs'], despair: ['Despair', 'Despairs'],
    light: ['light side point', 'light side points'], dark: ['dark side point', 'dark side points'],
};
const RESULT_ORDER: DieSymbol[] = ['triumph', 'despair', 'success', 'failure', 'advantage', 'threat', 'light', 'dark'];

/** The round button for a custom roll, and the roll panel that takes its place while a roll is open. */
export function DiceTray() {
    const request = useDiceStore(state => state.request);
    const openRoll = useDiceStore(state => state.openRoll);
    return request ? <RollPanel label={request.label} />
        : <button type="button" className="dice-bubble" aria-label="Custom roll" title="Custom roll" onClick={() => openRoll(CUSTOM_ROLL)}>
            <Dices aria-hidden className="w-6 h-6" />
        </button>;
}

/** Stays in its corner and leaves the page usable, so another skill can be picked while it is open. */
function RollPanel({ label }: { label: string }) {
    const { pool, dice, rolling, rollCount, request, use3d, close, change, upgrade, setDifficulty, reset, roll, setUse3d } = useDiceStore();
    const trayRef = useRef<DiceTrayHandle>(null);
    const panelRef = useRef<HTMLElement>(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const historyId = useId();
    // A throw is listed when its dice have landed.
    const pastRolls = useDiceStore(state => state.history).slice(rolling ? 1 : 0);
    // Also when another skill is picked while the panel is open: the keyboard is then ready to set up that roll.
    useEffect(() => panelRef.current?.focus(), [request]);

    return <>
        {historyOpen && pastRolls.length > 0 && <History id={historyId} rolls={pastRolls} onClose={() => setHistoryOpen(false)} />}
        <section ref={panelRef} tabIndex={-1} role="dialog" aria-label={`Roll: ${label}`} className="roll-panel"
            onKeyDown={event => { if (event.key === 'Escape') close(); }}>
            <div className="flex items-center justify-between gap-2">
                <h2 className="card-title flex-1">{label}</h2>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-primary" checked={use3d} onChange={event => setUse3d(event.target.checked)} />
                    3D dice
                </label>
                <Button variant="ghost" size="icon" aria-label="Close" onClick={close}><X /></Button>
            </div>
            {use3d && <DiceTray3d ref={trayRef} />}
            {use3d && <DiceSoundSettings />}
            {/* The panel hangs from the bottom of the window, so a result grows upwards and the buttons stay under the pointer. */}
            <div aria-live="polite">{dice && !rolling && <Result key={rollCount} dice={dice} />}</div>
            <label className="flex items-center justify-between gap-2 text-sm">
                Difficulty
                <select className="input py-1.5" value={pool.challenge === 0 && pool.difficulty < DIFFICULTIES.length ? pool.difficulty : 'other'}
                    onChange={event => setDifficulty(Number(event.target.value))}>
                    {DIFFICULTIES.map((name, index) => <option key={name} value={index}>{name} ({index})</option>)}
                    <option value="other" disabled hidden>Set by dice below</option>
                </select>
            </label>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {COUNTERS.map(type => <div key={type} role="group" aria-label={`${DIE_NAMES[type]} dice`} className="flex items-center gap-1.5 text-sm">
                    <Die type={type} className="text-2xl" />
                    <span className="flex-1">{DIE_NAMES[type]}</span>
                    <Button size="icon" variant="step" className="w-6 h-6" aria-label={`Remove ${DIE_NAMES[type]} die`}
                        disabled={pool[type] === 0} onClick={() => change(type, -1)}><Minus className="w-3.5 h-3.5" /></Button>
                    <span className="w-4 text-center font-semibold tabular-nums">{pool[type]}</span>
                    <Button size="icon" variant="step" className="w-6 h-6" aria-label={`Add ${DIE_NAMES[type]} die`}
                        onClick={() => change(type, 1)}><Plus className="w-3.5 h-3.5" /></Button>
                </div>)}
            </div>
            <div className="grid grid-cols-2 gap-x-4">
                <Button variant="outline" size="sm" title="Turns an Ability die into a Proficiency die, or adds an Ability die if there is none"
                    onClick={() => upgrade('ability')}><ArrowUp /> Upgrade ability</Button>
                <Button variant="outline" size="sm" title="Turns a Difficulty die into a Challenge die, or adds a Difficulty die if there is none"
                    onClick={() => upgrade('difficulty')}><ArrowUp /> Upgrade difficulty</Button>
            </div>
            {pastRolls.length > 0 && <button type="button" className="roll-history-toggle" aria-expanded={historyOpen} aria-controls={historyId}
                onClick={() => setHistoryOpen(!historyOpen)}>
                {historyOpen ? <ChevronRight aria-hidden className="w-4 h-4" /> : <ChevronLeft aria-hidden className="w-4 h-4" />}
                Roll history ({pastRolls.length})
            </button>}
            <div className="roll-actions">
                <Button className="flex-1" disabled={poolSize(pool) === 0 || rolling} onClick={() => { if (!trayRef.current?.roll()) roll(); }}>
                    <Dices /> {rolling ? 'Rolling…' : dice ? 'Roll again' : 'Roll'}
                </Button>
                <Button variant="outline" onClick={reset}><RotateCcw /> Reset</Button>
            </div>
        </section>
    </>;
}

/** What a roll comes down to, for showing it. */
function readRoll(dice: RolledDie[]) {
    const result = getRollResult(dice);
    return {
        result,
        shown: RESULT_ORDER.filter(symbol => result[symbol] > 0),
        // Force dice alone generate points; they don't succeed or fail.
        isCheck: dice.some(die => die.type !== 'force'),
        nameOf: (symbol: DieSymbol) => SYMBOL_NAMES[symbol][result[symbol] === 1 ? 0 : 1],
    };
}

/** The last rolls, newest first, in a window to the left of the roll panel. Kept until the page is reloaded. */
function History({ id, rolls, onClose }: { id: string; rolls: PastRoll[]; onClose: () => void }) {
    return <section id={id} aria-label="Roll history" className="roll-history"
        onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
        <div className="flex items-center justify-between gap-2">
            <h2 className="card-title">Roll history</h2>
            <Button variant="ghost" size="icon" aria-label="Close roll history" onClick={onClose}><X /></Button>
        </div>
        <ul aria-label="Roll history" className="divide-y text-sm">
            {rolls.map(({ id, label, dice }) => <PastResult key={id} label={label} dice={dice} />)}
        </ul>
    </section>;
}

function PastResult({ label, dice }: { label: string; dice: RolledDie[] }) {
    const { result, shown, isCheck, nameOf } = readRoll(dice);
    return <li className="flex items-center gap-2 py-2">
        <span className="flex-1 truncate" title={label}>{label}</span>
        {shown.map(symbol => <span key={symbol} title={`${result[symbol]} ${nameOf(symbol)}`} className="inline-flex items-center gap-0.5 tabular-nums">
            {result[symbol]}<SymbolIcon symbol={symbol} className="w-4 h-4" /><span className="sr-only">{nameOf(symbol)}</span>
        </span>)}
        {isCheck && <span className={result.success > 0 ? 'w-14 text-right text-success' : 'w-14 text-right text-destructive-text'}>
            {result.success > 0 ? 'Success' : 'Failure'}
        </span>}
    </li>;
}

/** The outcome first, in words and symbols, then every die it came from. */
function Result({ dice }: { dice: RolledDie[] }) {
    const { result, shown, isCheck, nameOf } = readRoll(dice);
    return <div className="roll-result">
        {isCheck && <p className={result.success > 0 ? 'roll-outcome text-success' : 'roll-outcome text-destructive-text'}>
            {result.success > 0 ? 'Success' : 'Failure'}
        </p>}
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {shown.map(symbol => <li key={symbol} className={symbol === 'triumph' || symbol === 'despair' ? 'roll-symbol roll-symbol-rare' : 'roll-symbol'}>
                <SymbolIcon symbol={symbol} className="w-6 h-6" />
                {result[symbol]} {nameOf(symbol)}
            </li>)}
            {shown.length === 0 && <li className="hint">Everything cancelled out</li>}
        </ul>
        <div className="flex flex-wrap gap-1">
            {dice.map((die, index) => {
                const face = FACES[die.type][die.face];
                const rare = face.includes('triumph') || face.includes('despair');
                const sides = face.map(symbol => SYMBOL_NAMES[symbol][0]).join(' and ') || 'blank';
                return <span key={index} role="img" aria-label={`${DIE_NAMES[die.type]}: ${sides}`} title={`${DIE_NAMES[die.type]}: ${sides}`}
                    className="inline-flex">
                    <Die type={die.type} face={face} className={rare ? 'die-rolled die-rare' : 'die-rolled'} />
                </span>;
            })}
        </div>
    </div>;
}
