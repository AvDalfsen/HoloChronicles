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

/** A book with the pages to read, such as "149" or "12 and 14". Pages are empty when they aren't known. */
export interface BookPages {
    book: string;
    pages: string;
}

/** "Edge of the Empire Core Rulebook - p. 49" as a book and its page. */
export function sourceBookPages(source: string): BookPages {
    return { book: sourceBook(source), pages: /-\s*p\.?\s*(\d+.*)$/i.exec(source)?.[1].trim() ?? '' };
}

/**
 * OggDude's own data has no rules text. Its descriptions only say "Please see page 149 of the Force and Destiny Core
 * Rulebook, or page 35 of the No Disintegrations Sourcebook for details." This takes that sentence out of a description
 * and gives its books. A description without such a sentence comes back whole, with no books.
 */
export function splitPageReferences(description: string): { before: string; books: BookPages[]; after: string } {
    const whole = { before: description, books: [], after: '' };
    const sentence = /Please see (pages? \d.*?),? for details\.?/.exec(description);
    if (!sentence) return whole;

    const books: BookPages[] = [];
    for (const part of sentence[1].split(/,?\s+(?:or\s+)?(?=pages? \d)/)) {
        const reference = /^pages? (\d[\d\s,–-]*(?:and \d+)?) (?:of|in) (?:the )?(.+)$/.exec(part);
        if (!reference) return whole;
        books.push({ book: reference[2].replace(/ (Sourcebook|Adventure Module)$/, ''), pages: reference[1] });
    }
    return {
        before: description.slice(0, sentence.index).trim(),
        books,
        after: description.slice(sentence.index + sentence[0].length).trim(),
    };
}
