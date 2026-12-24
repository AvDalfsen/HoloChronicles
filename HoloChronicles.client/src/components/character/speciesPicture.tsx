import { useState } from 'react';
import { SPECIES_API_KEY } from '@/pages/utils/fetcher';
import type { Species } from '@/types/species';

/**
 * The picture of a species, or nothing when it has none. OggDude's pictures are small (125 pixels tall), so they show
 * at their own size, in a frame of their background colour.
 */
export function SpeciesPicture({ species }: { species: Species }) {
    const [failedKey, setFailedKey] = useState<string | null>(null);
    const [frame, setFrame] = useState<{ key: string; colour?: string } | null>(null);
    if (failedKey === species.key) return null;
    return <div className="rounded p-2 species-pic"
        style={{ backgroundColor: frame?.key === species.key ? frame.colour : undefined }}>
        <img key={species.key} src={`${SPECIES_API_KEY}/${encodeURIComponent(species.key)}/image`} alt={species.name}
            className="block max-w-none" onError={() => setFailedKey(species.key)}
            onLoad={event => setFrame({ key: species.key, colour: backgroundColour(event.currentTarget) })} />
    </div>;
}

/**
 * The colour of an image's top-left pixel, so the frame around a picture can match its background. Transparent
 * pictures, and browsers that won't read the pixels, get no colour and show the card's own background.
 */
function backgroundColour(image: HTMLImageElement): string | undefined {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d');
        if (!context) return undefined;
        context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
        const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
        return alpha < 128 ? undefined : `rgb(${red}, ${green}, ${blue})`;
    } catch {
        return undefined;
    }
}
