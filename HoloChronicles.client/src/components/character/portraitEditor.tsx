import { useRef, useState } from 'react';
import { CharacterPicture } from '@/components/character/characterPicture';
import { Button } from '@/components/ui/button';
import { changePortrait, useCharacterStore } from '@/stores/characterStore';
import { PortraitError } from '@/stores/portraitStorage';
import type { Species } from '@/types/species';

/** The character's picture, with buttons to add, replace and remove a portrait. */
export function PortraitEditor({ species }: { species?: Species }) {
    const character = useCharacterStore(state => state.character);
    const fileInput = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const change = async (file: File | null) => {
        setBusy(true);
        setError(null);
        try {
            await changePortrait(file);
        } catch (problem) {
            if (!(problem instanceof PortraitError)) console.error('The portrait couldn\'t be changed:', problem);
            setError(problem instanceof PortraitError ? problem.message : 'Something went wrong with this picture. Try another one.');
        } finally {
            setBusy(false);
        }
    };

    return <div className="w-44 shrink-0 space-y-2">
        <CharacterPicture character={character} species={species} />
        <input ref={fileInput} type="file" accept="image/*" aria-label="Portrait file" className="hidden" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = ''; // so that picking the same file again also counts as a change
            if (file) void change(file);
        }} />
        <div className="flex gap-2">
            <Button size="sm" variant="outline" className="flex-1 px-2" disabled={busy} onClick={() => fileInput.current?.click()}>
                {busy ? 'Working…' : character.portrait ? 'Replace' : 'Add portrait'}
            </Button>
            {character.portrait && !busy && <Button size="sm" variant="outline" className="flex-1 px-2" onClick={() => void change(null)}>Remove</Button>}
        </div>
        {error && <p role="alert" className="error-text text-xs">{error}</p>}
    </div>;
}
