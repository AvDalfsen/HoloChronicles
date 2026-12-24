import { useState } from 'react';
import { PictureBox } from '@/components/character/pictureBox';
import { SPECIES_API_KEY } from '@/pages/utils/fetcher';
import type { Species } from '@/types/species';

/** The picture of a species in the picture box, which stays empty when there is none. */
export function SpeciesPicture({ species }: { species: Species }) {
    const [failedKey, setFailedKey] = useState<string | null>(null);
    if (failedKey === species.key) return <PictureBox />;
    return <PictureBox picture={{
        src: `${SPECIES_API_KEY}/${encodeURIComponent(species.key)}/image`, alt: species.name, onError: () => setFailedKey(species.key),
    }} />;
}
