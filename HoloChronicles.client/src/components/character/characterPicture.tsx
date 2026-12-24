import { useEffect, useState } from 'react';
import { PictureBox } from '@/components/character/pictureBox';
import { SpeciesPicture } from '@/components/character/speciesPicture';
import { loadPortrait } from '@/stores/portraitStorage';
import type { Character } from '@/types/character';
import type { Species } from '@/types/species';

/** The address of a stored portrait: undefined while it loads, and null when there is none in this browser. */
function usePortrait(id: string | undefined): string | null | undefined {
    const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
    useEffect(() => {
        if (!id) return;
        let url: string | null = null;
        let isCurrent = true;
        void loadPortrait(id).then(picture => {
            if (!isCurrent) return;
            url = picture && URL.createObjectURL(picture);
            setLoaded({ id, url });
        });
        return () => {
            isCurrent = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [id]);
    if (!id) return null;
    return loaded?.id === id ? loaded.url : undefined;
}

/** The character's portrait. Without one it's the picture of the species. */
export function CharacterPicture({ character, species }: { character: Character; species?: Species }) {
    const portrait = usePortrait(character.portrait);
    if (portrait === undefined) return <PictureBox loading />;
    if (portrait === null) return species ? <SpeciesPicture species={species} /> : <PictureBox />;
    return <PictureBox picture={{ src: portrait, alt: `Portrait of ${character.name.trim() || 'New character'}` }} />;
}
