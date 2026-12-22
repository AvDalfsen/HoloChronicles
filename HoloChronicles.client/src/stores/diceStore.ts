import { create } from 'zustand';
import { changeDice, createPool, rollPool, upgradePool, type DicePool, type DieType, type RolledDie } from '@/domain/dice/dice';

export interface RollRequest {
    /** What is being rolled, such as a skill's name. */
    label: string;
    /** The dice to start with, difficulty included. The player adjusts them in the panel. */
    pool: DicePool;
}

export const CUSTOM_ROLL: RollRequest = { label: 'Custom roll', pool: createPool() };

interface DiceState {
    /** What the open roll panel is for; null when it is closed. */
    request: RollRequest | null;
    pool: DicePool;
    /** The last roll of this pool; null until it is rolled or after the pool changes. */
    dice: RolledDie[] | null;
    /** Goes up with every roll, so an identical result still shows as a new one. */
    rollCount: number;
    /** Opens the roll panel. Any screen can call this with its own pool. */
    openRoll: (request: RollRequest) => void;
    close: () => void;
    change: (type: DieType, delta: number) => void;
    upgrade: (type: 'ability' | 'difficulty') => void;
    /** Sets the difficulty dice at once, replacing any challenge dice. */
    setDifficulty: (difficulty: number) => void;
    /** Back to the dice the request came with. */
    reset: () => void;
    roll: () => void;
}

/** The roll in progress. Not saved: it belongs to the moment, not to the character. */
export const useDiceStore = create<DiceState>()(set => ({
    request: null,
    pool: createPool(),
    dice: null,
    rollCount: 0,
    openRoll: request => set({ request, pool: request.pool, dice: null }),
    close: () => set({ request: null, dice: null }),
    change: (type, delta) => set(state => ({ pool: changeDice(state.pool, type, delta), dice: null })),
    upgrade: type => set(state => ({ pool: upgradePool(state.pool, type), dice: null })),
    setDifficulty: difficulty => set(state => ({ pool: { ...state.pool, difficulty, challenge: 0 }, dice: null })),
    reset: () => set(state => ({ pool: state.request?.pool ?? createPool(), dice: null })),
    roll: () => set(state => ({ dice: rollPool(state.pool), rollCount: state.rollCount + 1 })),
}));
