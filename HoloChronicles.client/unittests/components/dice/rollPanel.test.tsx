import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DiceTray } from '@/components/dice/rollPanel';
import { createPool } from '@/domain/dice/dice';
import { useDiceStore } from '@/stores/diceStore';

const count = (name: string) => within(screen.getByRole('group', { name: `${name} dice` })).getByText(/^\d+$/).textContent;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

// jsdom can't draw in 3D, so this stands in for the scene. The physics has its own tests.
const scene = vi.hoisted(() => ({ setDice: vi.fn(), roll: vi.fn(), dispose: vi.fn(), options: null as null | { onThrow: () => unknown; onHit: (hit: object) => void; onLand: () => void }, fails: false }));
vi.mock('@/components/dice/dice3d/diceScene', () => ({
    createDiceScene: (options: typeof scene.options) => {
        if (scene.fails) throw new Error('no WebGL');
        scene.options = options;
        return scene;
    },
}));

// Nor does it have sound.
const sound = vi.hoisted(() => ({ prepareDiceSound: vi.fn(), previewDiceSound: vi.fn(), playHit: vi.fn() }));
vi.mock('@/components/dice/diceSound', async original => ({ ...await original<object>(), ...sound }));

beforeEach(() => useDiceStore.setState(useDiceStore.getInitialState(), true));
afterEach(() => vi.restoreAllMocks());

describe('dice tray', () => {
    it('opens an empty custom roll from the bubble, and closes with Escape', () => {
        render(<DiceTray />);
        click('Custom roll');
        const panel = screen.getByRole('dialog', { name: 'Roll: Custom roll' });
        expect(screen.getByRole('button', { name: 'Roll' })).toBeDisabled();
        click('Add Boost die');
        expect(count('Boost')).toBe('1');
        expect(screen.getByRole('button', { name: 'Roll' })).toBeEnabled();
        fireEvent.keyDown(panel, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Custom roll' })).toBeInTheDocument();
    });

    it('sets difficulty, upgrades it, and resets to the dice it was opened with', () => {
        useDiceStore.getState().openRoll({ label: 'Athletics', pool: createPool({ ability: 2 }) });
        render(<DiceTray />);
        const difficulty = screen.getByRole('combobox', { name: 'Difficulty' });
        fireEvent.change(difficulty, { target: { value: '2' } });
        expect(count('Difficulty')).toBe('2');
        click('Upgrade difficulty');
        expect([count('Difficulty'), count('Challenge')]).toEqual(['1', '1']);
        expect(difficulty).toHaveValue('other');
        click('Reset');
        expect([count('Ability'), count('Difficulty'), count('Challenge')]).toEqual(['2', '0', '0']);
    });

    it('shows the net result in words with every die, until the pool changes', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999);
        useDiceStore.getState().openRoll({ label: 'Athletics', pool: createPool({ proficiency: 1, difficulty: 1 }) });
        render(<DiceTray />);
        click('Roll');
        // A Triumph (one success) against one failure and one threat: no net success, so the check fails.
        expect(screen.getByText('Failure')).toBeInTheDocument();
        expect(screen.getByText('1 Triumph')).toBeInTheDocument();
        expect(screen.getByText('1 threat')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Difficulty: failure and threat' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Roll again' })).toBeInTheDocument();
        click('Add Boost die');
        expect(screen.queryByText('Failure')).not.toBeInTheDocument();
    });

    it('lists the last rolls in the roll history, newest first', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999);
        const roll = (label: string, pool: object) => {
            act(() => useDiceStore.getState().openRoll({ label, pool: createPool(pool) }));
            click(screen.queryByRole('button', { name: 'Roll again' }) ? 'Roll again' : 'Roll');
        };
        render(<DiceTray />);
        click('Custom roll');
        expect(screen.queryByRole('button', { name: /Roll history/ })).not.toBeInTheDocument();
        roll('Athletics', { proficiency: 1 });
        roll('Brawl', { difficulty: 1 });
        click('Roll history (2)');
        const rows = () => within(screen.getByRole('list', { name: 'Roll history' })).getAllByRole('listitem').map(row => row.textContent);
        expect(rows()).toEqual(['Brawl1failure1threatFailure', 'Athletics1Triumph1successSuccess']);
        for (let i = 0; i < 12; i++) act(() => useDiceStore.getState().roll());
        expect(rows()).toHaveLength(10);
        // Escape in the history closes only the history.
        fireEvent.keyDown(screen.getByRole('list', { name: 'Roll history' }), { key: 'Escape' });
        expect(screen.queryByRole('region', { name: 'Roll history' })).not.toBeInTheDocument();
        expect(screen.getByRole('dialog', { name: 'Roll: Brawl' })).toBeInTheDocument();
    });

    it('does not call a Force roll a success or failure', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        useDiceStore.getState().openRoll({ label: 'Force', pool: createPool({ force: 1 }) });
        render(<DiceTray />);
        click('Roll');
        expect(screen.getByText('1 dark side point')).toBeInTheDocument();
        expect(screen.queryByText('Failure')).not.toBeInTheDocument();
    });
});

describe('3D dice', () => {
    const openWith3d = async (pool = createPool({ ability: 2, difficulty: 1 })) => {
        useDiceStore.getState().openRoll({ label: 'Athletics', pool });
        render(<DiceTray />);
        await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: '3D dice' })); });
        await act(async () => { await vi.dynamicImportSettled(); });
    };
    beforeEach(() => { vi.clearAllMocks(); scene.fails = false; });
    afterEach(() => localStorage.clear());

    it('is off at first, and remembers the choice', async () => {
        await openWith3d();
        expect(localStorage.getItem('dice3d')).toBe('true');
        expect(scene.setDice).toHaveBeenLastCalledWith(['ability', 'ability', 'difficulty']);
        click('Close');
        expect(scene.dispose).toHaveBeenCalled();
    });

    it('throws with the Roll button and shows the result only when the dice have landed', async () => {
        await openWith3d();
        click('Roll');
        expect(scene.roll).toHaveBeenCalledOnce();
        expect(useDiceStore.getState().dice).toBeNull();
        act(() => { scene.options!.onThrow(); });
        expect(screen.getByRole('button', { name: 'Rolling…' })).toBeDisabled();
        expect(screen.queryByText(/^(Success|Failure)$/)).not.toBeInTheDocument();
        act(() => scene.options!.onLand());
        expect(screen.getByText(/^(Success|Failure)$/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Roll again' })).toBeEnabled();
        // The throw itself does not refill the tray; a change to the pool does.
        expect(scene.setDice).toHaveBeenCalledOnce();
        click('Add Boost die');
        expect(scene.setDice).toHaveBeenLastCalledWith(['ability', 'ability', 'boost', 'difficulty']);
    });

    it('offers sound only with 3D dice, and the type of sound only with sound on', async () => {
        useDiceStore.getState().openRoll({ label: 'Athletics', pool: createPool({ ability: 1 }) });
        const { unmount } = render(<DiceTray />);
        expect(screen.queryByRole('checkbox', { name: 'Sound' })).not.toBeInTheDocument();
        unmount();

        await openWith3d();
        const hit = { time: 0, strength: 1, onDie: false };
        expect(screen.queryByRole('combobox', { name: 'Type of sound' })).not.toBeInTheDocument();
        scene.options!.onHit(hit);
        expect(sound.playHit).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('checkbox', { name: 'Sound' }));
        expect(sound.previewDiceSound).toHaveBeenLastCalledWith('felt');
        fireEvent.change(screen.getByRole('combobox', { name: 'Type of sound' }), { target: { value: 'tray' } });
        expect(sound.previewDiceSound).toHaveBeenLastCalledWith('tray');
        scene.options!.onHit(hit);
        expect(sound.playHit).toHaveBeenCalledWith('tray', hit);
        expect([localStorage.getItem('diceSound'), localStorage.getItem('diceSurface')]).toEqual(['true', 'tray']);
    });

    it('keeps a throw in the history when its dice are taken away in the air', async () => {
        await openWith3d();
        act(() => { scene.options!.onThrow(); });
        expect(screen.queryByRole('button', { name: /Roll history/ })).not.toBeInTheDocument();
        click('Add Boost die');
        expect(screen.getByRole('button', { name: 'Roll history (1)' })).toBeInTheDocument();
    });

    it('shows the result right away when 3D dice are turned off during a throw', async () => {
        await openWith3d();
        act(() => { scene.options!.onThrow(); });
        fireEvent.click(screen.getByRole('checkbox', { name: '3D dice' }));
        expect(screen.getByText(/^(Success|Failure)$/)).toBeInTheDocument();
    });

    it('rolls flat dice for a very large pool', async () => {
        await openWith3d(createPool({ ability: 20, boost: 1 }));
        click('Roll');
        expect(scene.roll).not.toHaveBeenCalled();
        expect(screen.getByText(/^(Success|Failure)$/)).toBeInTheDocument();
    });

    it('rolls flat dice when the browser can not draw in 3D', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => { });
        scene.fails = true;
        await openWith3d();
        expect(screen.getByText(/can’t show 3D dice/)).toBeInTheDocument();
        click('Roll');
        expect(screen.getByText(/^(Success|Failure)$/)).toBeInTheDocument();
    });
});
