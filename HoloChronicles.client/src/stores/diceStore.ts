import { create } from 'zustand';
import { DICE_SURFACES, type DiceSurface } from '@/components/dice/diceSound';
import { readSetting, writeSetting } from '@/lib/browserSettings';
import { changeDice, createPool, rollPool, upgradePool, type DicePool, type DieType, type RolledDie } from '@/domain/dice/dice';

export interface RollRequest {
    /** What is being rolled, such as a skill's name. */
    label: string;
    /** The dice to start with, difficulty included. The player adjusts them in the panel. */
    pool: DicePool;
}

export interface PastRoll {
    id: number;
    label: string;
    dice: RolledDie[];
}

const MAX_HISTORY = 10;

export const CUSTOM_ROLL: RollRequest = { label: 'Custom roll', pool: createPool() };

/** These choices are kept in this browser, like the theme. */
const DICE_3D_KEY = 'dice3d', SOUND_KEY = 'diceSound', SURFACE_KEY = 'diceSurface';

function savedSurface(): DiceSurface {
    const saved = readSetting(SURFACE_KEY);
    return saved && saved in DICE_SURFACES ? saved as DiceSurface : 'felt';
}

interface DiceState {
    /** What the open roll panel is for; null when it is closed. */
    request: RollRequest | null;
    pool: DicePool;
    /** The last roll of this pool; null until it is rolled or after the pool changes. */
    dice: RolledDie[] | null;
    /** True while the 3D dice are in the air: `dice` is known, but not to be shown yet. */
    rolling: boolean;
    use3d: boolean;
    /** Sound for the 3D dice, and what they sound like they land on. */
    sound: boolean;
    surface: DiceSurface;
    /** Goes up with every roll, so an identical result still shows as a new one. */
    rollCount: number;
    /** The last rolls, newest first, the one in `dice` included. */
    history: PastRoll[];
    /** Opens the roll panel. Any screen can call this with its own pool. */
    openRoll: (request: RollRequest) => void;
    close: () => void;
    change: (type: DieType, delta: number) => void;
    upgrade: (type: 'ability' | 'difficulty') => void;
    /** Sets the difficulty dice at once, replacing any challenge dice. */
    setDifficulty: (difficulty: number) => void;
    /** Back to the dice the request came with. */
    reset: () => void;
    /** Rolls and shows the result at once. */
    roll: () => void;
    /** Rolls for the 3D dice, which show the result when they `land`. */
    throwDice: () => RolledDie[];
    land: () => void;
    setUse3d: (use3d: boolean) => void;
    setSound: (sound: boolean) => void;
    setSurface: (surface: DiceSurface) => void;
}

const NOT_ROLLED = { dice: null, rolling: false };

/** A roll counts from the moment it is made: dice that are taken away in the air still end up in the history. */
function newRoll({ pool, request, rollCount, history }: DiceState, rolling: boolean) {
    const dice = rollPool(pool), id = rollCount + 1;
    return { dice, rolling, rollCount: id, history: [{ id, label: request?.label ?? CUSTOM_ROLL.label, dice }, ...history].slice(0, MAX_HISTORY) };
}

/** The roll in progress. Not saved: it belongs to the moment, not to the character. */
export const useDiceStore = create<DiceState>()((set, get) => ({
    request: null,
    pool: createPool(),
    dice: null,
    rolling: false,
    use3d: readSetting(DICE_3D_KEY) === 'true',
    sound: readSetting(SOUND_KEY) === 'true',
    surface: savedSurface(),
    rollCount: 0,
    history: [],
    openRoll: request => set({ request, pool: request.pool, ...NOT_ROLLED }),
    close: () => set({ request: null, ...NOT_ROLLED }),
    change: (type, delta) => set(state => ({ pool: changeDice(state.pool, type, delta), ...NOT_ROLLED })),
    upgrade: type => set(state => ({ pool: upgradePool(state.pool, type), ...NOT_ROLLED })),
    setDifficulty: difficulty => set(state => ({ pool: { ...state.pool, difficulty, challenge: 0 }, ...NOT_ROLLED })),
    reset: () => set(state => ({ pool: state.request?.pool ?? createPool(), ...NOT_ROLLED })),
    roll: () => set(state => newRoll(state, false)),
    throwDice: () => {
        const roll = newRoll(get(), true);
        set(roll);
        return roll.dice;
    },
    land: () => set({ rolling: false }),
    setUse3d: use3d => {
        writeSetting(DICE_3D_KEY, String(use3d));
        // Dice in the air go away with the tray, so their result shows right away.
        set({ use3d, rolling: false });
    },
    setSound: sound => {
        writeSetting(SOUND_KEY, String(sound));
        set({ sound });
    },
    setSurface: surface => {
        writeSetting(SURFACE_KEY, surface);
        set({ surface });
    },
}));
