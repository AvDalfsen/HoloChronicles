import { Link } from 'react-router-dom';
import TopBar from '@/components/character/topBar';
import { Button } from '@/components/ui/button';

/** For an address without a page. */
export function NotFound() {
    return <div className="max-w-xl mx-auto mt-16 text-center space-y-6">
        <h1 className="page-title">Page not found</h1>
        <figure className="space-y-1">
            <blockquote className="text-lg italic">“If an item does not appear in our records, it does not exist.”</blockquote>
            <figcaption className="text-sm hint">Jocasta Nu, Jedi Archives</figcaption>
        </figure>
        <p>She was wrong about Kamino, so this page may still turn up. Check the address for a typo, or it may be a part
            of HoloChronicles that hasn't been built yet.</p>
        <div className="flex flex-wrap justify-center gap-3">
            <Button asChild><Link to="/">Go to the start page</Link></Button>
            <Button asChild variant="outline"><Link to="/character">Open the character builder</Link></Button>
        </div>
    </div>;
}

/** The same with the top bar, for an address outside the character builder, which has its own layout. */
export default function NotFoundPage() {
    return <div className="app-shell">
        <TopBar />
        <div className="app-body">
            <main className="main-content"><NotFound /></main>
        </div>
    </div>;
}
