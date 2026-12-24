import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { readCharacter } from '@/domain/character/validation';
import CharacterDetails from '@/pages/character/character-details';
import { useCharacterStore } from '@/stores/characterStore';
import { createDefaultCharacter } from '@/types/defaultCharacter';

const character = () => useCharacterStore.getState().character;

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    render(<CharacterDetails />);
});

describe('Character Details', () => {
    it('keeps everything the player fills in', () => {
        const values = {
            'Name': 'Vette', 'Player name': 'Sam', 'Campaign': 'Lost Droids', 'Short description': 'Slicer', 'Gender': 'Female', 'Age': '27',
            'Height': '1.68 m', 'Build': 'Slim', 'Hair': 'None', 'Eyes': 'Green', 'Other notable features': 'A scar', 'Biography': 'Born on Ryloth.\nLeft early.',
        };
        for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
        for (const [label, value] of Object.entries(values)) expect(screen.getByRole('textbox', { name: label })).toHaveValue(value);
        expect(character()).toMatchObject({
            name: 'Vette', description: 'Slicer', background: 'Born on Ryloth.\nLeft early.',
            details: {
                playerName: 'Sam', campaign: 'Lost Droids', gender: 'Female', age: '27', height: '1.68 m',
                build: 'Slim', hair: 'None', eyes: 'Green', otherFeatures: 'A scar',
            },
        });
        const saved = JSON.parse(localStorage.getItem('swrpg-character')!).state.character;
        expect(readCharacter(saved)).toEqual({ ok: true, character: character() });
    });

    it('changes nothing else about the character', () => {
        fireEvent.change(screen.getByLabelText('Age'), { target: { value: '40' } });
        expect(character()).toEqual({ ...createDefaultCharacter(), details: { age: '40' } });
    });
});

describe('details of a saved character', () => {
    it('may be missing, as in characters from before they existed', () => {
        expect(readCharacter(createDefaultCharacter('Old')).ok).toBe(true);
    });

    it('are refused when they are not text', () => {
        expect(readCharacter({ ...createDefaultCharacter(), details: { age: 27 } })).toMatchObject({ ok: false, message: expect.stringContaining('details.age') });
    });
});
