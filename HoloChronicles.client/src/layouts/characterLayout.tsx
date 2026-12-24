import Sidebar from '@/components/character/sideBar';
import { SaveWarning } from '@/components/character/saveWarning';
import { DiceTray } from '@/components/dice/rollPanel';
import { ErrorBoundary } from '@/components/ui/errorBoundary';
import { Outlet, useLocation } from 'react-router-dom';

export default function CharacterLayout() {
    const { pathname } = useLocation();
    return (
        <>
            <Sidebar />
            <main className="main-content">
                <SaveWarning />
                <ErrorBoundary key={pathname}>
                    <Outlet />
                </ErrorBoundary>
            </main>
            <DiceTray />
        </>
    );
}