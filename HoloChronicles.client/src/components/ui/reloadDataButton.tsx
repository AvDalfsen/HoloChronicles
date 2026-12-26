import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { clearGameData } from '@/pages/utils/fetcher';
import { Button } from './button';

const reloadPage = () => window.location.reload();

/** Gets the game data from the server again, for after its files changed. The page then starts over, so nothing old is left in it. */
export function ReloadDataButton({ onCleared = reloadPage }: { onCleared?: () => void }) {
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const reload = async () => {
        setFailed(false);
        setLoading(true);
        const cleared = await clearGameData();
        setLoading(false);
        setFailed(!cleared);
        if (cleared) onCleared();
    };
    return <>
        {failed && <span role="alert" className="text-sm error-text">The server can't be reached, so your game data stays as it was.</span>}
        <Button variant="onPrimary" size="sm" aria-label="Reload game data" title="Reload game data from the server" disabled={loading} onClick={() => void reload()}>
            <RefreshCw className={loading ? 'animate-spin' : undefined} />
        </Button>
    </>;
}
