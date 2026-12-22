import { Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { downloadJson } from '@/lib/download';
import { replaceUnreadableCharacter } from '@/stores/characterStore';
import { useSaveStatus } from '@/stores/characterStorage';

/** Shows the character pages, unless the saved character can't be opened. The player then decides what happens to it. */
export function UnreadableSaveCheck() {
    const unreadable = useSaveStatus(state => state.unreadable);
    if (!unreadable) return <Outlet />;
    return <main className="landing">
        <div role="alert" className="max-w-xl space-y-4">
            <h1 className="page-title">Your saved character can't be opened</h1>
            <p>{unreadable.reason}</p>
            <p>Nothing has been deleted. Download the character first if you may still want it. Starting a new character
                permanently replaces the saved one.</p>
            <div className="flex flex-wrap gap-3">
                <Button onClick={() => downloadJson('unreadable-character.json', unreadable.text)}>Download saved character</Button>
                <Button variant="outline" onClick={replaceUnreadableCharacter}>Delete it and start a new character</Button>
            </div>
        </div>
    </main>;
}
