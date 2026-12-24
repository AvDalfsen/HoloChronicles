import { Navigate, Outlet } from 'react-router-dom';
import { useSaveStatus } from '@/stores/characterStorage';

/** Shows the builder when this tab has a character open. Otherwise the player goes to the list to pick one. */
export function OpenCharacterCheck() {
    const isOpen = useSaveStatus(state => state.openId !== null && !state.unreadable);
    return isOpen ? <Outlet /> : <Navigate to="/character" replace />;
}
