import { describe, expect, it } from 'vitest';
import { bookLine, compareBooks } from '@/lib/sourceBooks';

// The books OggDude's species data cites.
const SPECIES_BOOKS = [
    'Age of Rebellion Core Rulebook', 'Allies and Adversaries', 'Chronicles of the Gatekeeper', 'Collapse of the Republic',
    'Cyphers and Masks', 'Dangerous Covenants', 'Dawn of Rebellion', 'Desperate Allies', 'Disciples of Harmony',
    'Edge of the Empire Core Rulebook', 'Endless Vigil', 'Enter the Unknown', 'Far Horizons', 'Fly Casual',
    'Force and Destiny Core Rulebook', 'Forged in Battle', 'Friends Like These', 'Fully Operational', 'Keeping the Peace',
    'Knights of Fate', 'Lead by Example', 'Lords of Nal Hutta', 'Nexus of Power', 'No Disintegrations', 'Rise of the Separatists',
    'Savage Spirits', 'Special Modifications', 'Stay on Target', 'Strongholds of Resistance', 'Suns of Fortune',
    'Unlimited Power', 'Unofficial Species Menagerie',
];

describe('source books', () => {
    it('places every book the species data cites in a line', () => {
        expect(SPECIES_BOOKS.filter(book => bookLine(book) === 'Other')).toEqual([]);
        expect(bookLine('Suns of Fortune')).toBe('Edge of the Empire');
        expect(bookLine('Desperate Allies')).toBe('Age of Rebellion');
        expect(bookLine('Keeping the Peace')).toBe('Force and Destiny');
        expect(bookLine('Unofficial Species Menagerie')).toBe('Unofficial');
        expect(bookLine('Some Homebrew')).toBe('Other');
    });

    it('counts the six era books outside the three lines', () => {
        expect(['Allies and Adversaries', 'Collapse of the Republic', 'Dawn of Rebellion', 'Gadgets and Gear', 'Rise of the Separatists',
            'Starships and Speeders'].map(bookLine)).toEqual(Array(6).fill('Era and universal books'));
    });

    it('orders by line, core rulebook first', () => {
        expect(['Rise of the Separatists', 'Suns of Fortune', 'Force and Destiny Core Rulebook', 'Edge of the Empire Core Rulebook', 'Unofficial Species Menagerie']
            .sort(compareBooks)).toEqual(['Edge of the Empire Core Rulebook', 'Suns of Fortune', 'Force and Destiny Core Rulebook', 'Rise of the Separatists', 'Unofficial Species Menagerie']);
    });
});
