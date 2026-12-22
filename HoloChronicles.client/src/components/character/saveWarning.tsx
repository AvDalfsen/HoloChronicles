import { Button } from '@/components/ui/button';
import { saveCharacterAgain } from '@/stores/characterStore';
import { useSaveStatus } from '@/stores/characterStorage';

/** Shown while the character on the screen is ahead of the saved one. Every later change tries to save it again too. */
export function SaveWarning() {
    const failed = useSaveStatus(state => state.failed);
    if (!failed) return null;
    return <div role="alert" className="save-warning">
        <p><strong className="error-text">Your latest changes aren't saved.</strong> The browser's storage is full or turned off, so
            you'll lose them if you close or reload this page.</p>
        <Button variant="outline" size="sm" onClick={saveCharacterAgain}>Try again</Button>
    </div>;
}
