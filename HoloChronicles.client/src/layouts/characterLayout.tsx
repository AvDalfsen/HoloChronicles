import TopBar from '@/components/character/topBar';
import Sidebar from '@/components/character/sideBar';
import { DiceTray } from '@/components/dice/rollPanel';
import { Outlet } from 'react-router-dom';

export default function CharacterLayout() {
    return (
        <div className="app-shell">
            <TopBar />
            <div className="app-body">
                <Sidebar />
                <main className="main-content">
                    <Outlet />
                </main>
            </div>
            <DiceTray />
        </div>
    );
}