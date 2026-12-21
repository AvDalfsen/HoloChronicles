import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Overview from '@/pages/character/overview';
import { useCharacterStore } from '@/stores/characterStore';

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
});

function addXp(amount: string) {
    fireEvent.change(screen.getByLabelText('Add XP'), { target: { value: amount } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
}

describe('overview experience', () => {
    it('adds XP as earned XP and leaves starting XP alone', () => {
        render(<Overview />);
        addXp('50');
        addXp('15');
        const character = useCharacterStore.getState().character;
        expect(character.experience.experienceRanks).toMatchObject({ startingRanks: 0, purchasedRanks: 65 });
        expect(character.xp).toBe(110 + 65);
        expect(screen.getByText(/earned XP 65/)).toBeInTheDocument();
    });

    it('rejects an invalid amount without changing the character', () => {
        render(<Overview />);
        const before = useCharacterStore.getState().character;
        addXp('0');
        expect(screen.getByRole('alert')).toHaveTextContent('whole, positive amount');
        expect(useCharacterStore.getState().character).toBe(before);
    });
});
