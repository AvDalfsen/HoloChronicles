import type { BookPages } from '@/lib/sourceBooks';

const CORE = / Core Rulebook$/;

/** Where to read more: a book on each line, with its pages on the right. */
export function BookList({ books }: { books: readonly BookPages[] }) {
    return <ul className="book-list" aria-label="Sources">
        {books.map(({ book, pages }, index) => <li key={index}>
            <span>{book.replace(CORE, '')}{CORE.test(book) && <span className="book-list-core"> Core Rulebook</span>}</span>
            {pages && <span className="book-list-pages">{/^\d+$/.test(pages) ? 'p.' : 'pp.'} {pages}</span>}
        </li>)}
    </ul>;
}
