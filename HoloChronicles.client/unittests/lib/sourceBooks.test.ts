import { describe, expect, it } from 'vitest';
import { bookLine, compareBooks, sourceBookPages, splitPageReferences } from '@/lib/sourceBooks';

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

describe('page references', () => {
    it('gives the books and pages of a sentence that names them', () => {
        expect(splitPageReferences('Please see page 149 of the Force and Destiny Core Rulebook, pages 35 and 36 of the No Disintegrations Sourcebook, or page 12 of the Jewel of Yavin Adventure Module, for details.')).toEqual({
            before: '', after: '',
            books: [
                { book: 'Force and Destiny Core Rulebook', pages: '149' },
                { book: 'No Disintegrations', pages: '35 and 36' },
                { book: 'Jewel of Yavin', pages: '12' },
            ],
        });
    });

    it('keeps the text around the sentence', () => {
        const { before, books, after } = splitPageReferences('Armor. Please see pages 5-7 of the Fly Casual Sourcebook for details. [P][I]Rare.[i]');
        expect([before, after]).toEqual(['Armor.', '[P][I]Rare.[i]']);
        expect(books).toEqual([{ book: 'Fly Casual', pages: '5-7' }]);
    });

    it('leaves other descriptions alone', () => {
        for (const text of ['', 'He may parry (see page 210).', 'Please see "Notable Features" for a description.']) {
            expect(splitPageReferences(text)).toEqual({ before: text, books: [], after: '' });
        }
    });

    it('reads the sources that the server sends', () => {
        expect(sourceBookPages('Fly Casual - p. 49')).toEqual({ book: 'Fly Casual', pages: '49' });
        expect(sourceBookPages('User Data')).toEqual({ book: 'User Data', pages: '' });
    });
});
