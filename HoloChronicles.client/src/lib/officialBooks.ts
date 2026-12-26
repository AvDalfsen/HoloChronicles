import { includeAll, optionsFrom, type FilterGroup, type FilterState } from './filters';
import { bookAbbreviation, bookLine, compareBooks, sourceBook } from './sourceBooks';

/** The filter on books that lists of game data share. */
export function bookFilterGroup<T extends { sources?: string[] }>(items: readonly T[]): FilterGroup<T> {
    const books = (item: T) => (item.sources?.length ? item.sources.map(sourceBook) : ['No source']);
    return {
        key: 'source', label: 'Source', values: books, selectAll: true, primary: true,
        options: optionsFrom(items, books, undefined, compareBooks).map(option => ({ ...option, short: bookAbbreviation(option.value), category: bookLine(option.value) })),
    };
}

/** Every official book is selected by default ("any of"), so a click on a book's chip rules it out. Unofficial content is there to opt into. */
export function officialBooksOnly<T>(groups: readonly FilterGroup<T>[]): FilterState {
    const source = groups.find(group => group.key === 'source');
    if (!source) return {};
    const official = includeAll(source);
    for (const option of source.options) if (option.category === 'Unofficial') delete official.chips[option.value];
    return { source: official };
}
