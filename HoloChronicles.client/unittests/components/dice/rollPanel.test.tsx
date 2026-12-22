import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DiceTray } from '@/components/dice/rollPanel';
import { createPool } from '@/domain/dice/dice';
import { useDiceStore } from '@/stores/diceStore';

const count = (name: string) => within(screen.getByRole('group', { name: `${name} dice` })).getByText(/^\d+$/).textContent;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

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

    it('does not call a Force roll a success or failure', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        useDiceStore.getState().openRoll({ label: 'Force', pool: createPool({ force: 1 }) });
        render(<DiceTray />);
        click('Roll');
        expect(screen.getByText('1 dark side point')).toBeInTheDocument();
        expect(screen.queryByText('Failure')).not.toBeInTheDocument();
    });
});
