/**
 * Fantasy Flight's Star Wars books by product line, for grouping sources. Each core rulebook started a line with its own
 * supplements and adventures; the later era books (Dawn of Rebellion and the rest) belong to no single line.
 */
export const BOOK_LINES = [
    'Edge of the Empire',
    'Age of Rebellion',
    'Force and Destiny',
    'Era and universal books',
    'Unofficial',
    'Other',
] as const;

export type BookLine = typeof BOOK_LINES[number];

const BOOKS: Record<Exclude<BookLine, 'Unofficial' | 'Other'>, string[]> = {
    'Edge of the Empire': [
        'Edge of the Empire Core Rulebook', 'Edge of the Empire Beginner Game', 'Edge of the Empire Game Master\'s Kit',
        'Beyond the Rim', 'Dangerous Covenants', 'Enter the Unknown', 'Far Horizons', 'Fly Casual', 'Friends Like These',
        'Jewel of Yavin', 'Lords of Nal Hutta', 'Mask of the Pirate Queen', 'No Disintegrations', 'Special Modifications',
        'Suns of Fortune', 'The Long Arm of the Hutt', 'Long Arm of the Hutt',
    ],
    'Age of Rebellion': [
        'Age of Rebellion Core Rulebook', 'Age of Rebellion Beginner Game', 'Age of Rebellion Game Master\'s Kit',
        'Cyphers and Masks', 'Desperate Allies', 'Forged in Battle', 'Fully Operational', 'Lead by Example',
        'Onslaught at Arda I', 'Operation: Shadowpoint', 'Operation Shadowpoint', 'Rescue at Glare Peak', 'Stay on Target',
        'Strongholds of Resistance',
    ],
    'Force and Destiny': [
        'Force and Destiny Core Rulebook', 'Force and Destiny Beginner Game', 'Force and Destiny Game Master\'s Kit',
        'Chronicles of the Gatekeeper', 'Disciples of Harmony', 'Endless Vigil', 'Ghosts of Dathomir', 'Keeping the Peace',
        'Knights of Fate', 'Nexus of Power', 'Savage Spirits', 'Unlimited Power',
    ],
    'Era and universal books': [
        'Allies and Adversaries', 'Collapse of the Republic', 'Dawn of Rebellion', 'Gadgets and Gear', 'Rise of the Separatists',
        'Starships and Speeders',
    ],
};

const LINE_OF = new Map<string, BookLine>(
    Object.entries(BOOKS).flatMap(([line, books]) => books.map(book => [book.toLowerCase(), line as BookLine])),
);

export function bookLine(book: string): BookLine {
    if (/unofficial/i.test(book)) return 'Unofficial';
    return LINE_OF.get(book.toLowerCase()) ?? 'Other';
}

/** By line, then the core rulebook (or beginner game and kit) first, then alphabetically. */
export function compareBooks(a: string, b: string): number {
    const rank = (book: string) => /core rulebook/i.test(book) ? 0 : /beginner game|game master's kit/i.test(book) ? 1 : 2;
    return BOOK_LINES.indexOf(bookLine(a)) - BOOK_LINES.indexOf(bookLine(b)) || rank(a) - rank(b) || a.localeCompare(b);
}

/** "Edge of the Empire Core Rulebook - p. 49" is filed under its book. */
export function sourceBook(source: string): string {
    return source.replace(/\s*-\s*p\.?\s*\d+.*$/i, '').trim();
}

const MINOR_WORDS = new Set(['of', 'the', 'and', 'a', 'an', 'in', 'on', 'to', 'for', 'by']);

/**
 * A book's short name, the way players abbreviate them: the core rulebooks are EotE, AoR and FaD; other books take
 * the first letter of each word, lowercase for small words (Collapse of the Republic is CotR).
 */
export function bookAbbreviation(book: string): string {
    const words = book.replace(/\s+Core Rulebook$/i, '').split(/[\s-]+/).filter(Boolean);
    return words.map(word => MINOR_WORDS.has(word.toLowerCase()) ? word[0].toLowerCase() : word[0].toUpperCase()).join('');
}

/** The short names of the books a definition comes from, such as "EotE CRB, DoH", for a compact Source column. */
export function sourceAbbreviations(sources: readonly string[] | undefined): string {
    return [...new Set((sources ?? []).map(source => bookAbbreviation(sourceBook(source))))].join(', ');
}
