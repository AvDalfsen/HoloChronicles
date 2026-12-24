import { Outlet } from 'react-router-dom';
import TopBar from '@/components/character/topBar';

/** Every page of the site: the top bar, with the page below it. The bar stays in place between pages, and so does the login. */
export default function SiteLayout() {
    return (
        <div className="app-shell">
            <TopBar />
            <div className="app-body">
                <Outlet />
            </div>
        </div>
    );
}
