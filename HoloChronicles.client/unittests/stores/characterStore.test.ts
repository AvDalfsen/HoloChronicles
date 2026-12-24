import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCharacterStore } from '../../src/stores/characterStore';
import { defaultCharacter } from '../../src/types/defaultCharacter';

beforeEach(() => {
    useCharacterStore.getState().resetCharacter();
});

describe('characterStore', () => {
    it('should initialize with the default character', () => {
        const character = useCharacterStore.getState().character;
        expect(character).toEqual(defaultCharacter);
    });

    it('should update the character with new values', () => {
        useCharacterStore.getState().updateCharacter({ name: 'Obi-Wan' });
        const character = useCharacterStore.getState().character;
        expect(character.name).toBe('Obi-Wan');
    });

    it('should reset to the default character', () => {
        useCharacterStore.getState().updateCharacter({ name: 'Anakin' });
        useCharacterStore.getState().resetCharacter();
        const character = useCharacterStore.getState().character;
        expect(character).toEqual(defaultCharacter);
    });
});
