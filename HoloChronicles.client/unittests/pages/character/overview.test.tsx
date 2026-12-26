import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Overview from '@/pages/character/overview';
import { useCharacterStore } from '@/stores/characterStore';

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
});

function addXp(amount: string) {
    fireEvent.change(screen.getByLabelText('Add XP'), { target: { value: amount } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Experience' })).getByRole('button', { name: 'Add' }));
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

describe('overview credits', () => {
    const add = (amount: string) => {
        const form = within(screen.getByRole('region', { name: 'Credits' }));
        fireEvent.change(form.getByLabelText('Add credits'), { target: { value: amount } });
        fireEvent.click(form.getByRole('button', { name: 'Add' }));
    };
    const credits = () => useCharacterStore.getState().character.credits;

    it('adds credits, and takes them away with a minus', () => {
        useCharacterStore.getState().updateCharacter({ credits: 500 });
        render(<Overview />);
        add('250');
        expect(credits()).toBe(750);
        add('-700');
        expect(credits()).toBe(50);
    });

    it.each([['-51', 'only have 50'], ['0', 'whole number'], ['1.5', 'whole number']])('refuses %s', (amount, message) => {
        useCharacterStore.getState().updateCharacter({ credits: 50 });
        render(<Overview />);
        add(amount);
        expect(screen.getByRole('alert')).toHaveTextContent(message);
        expect(credits()).toBe(50);
    });
});
