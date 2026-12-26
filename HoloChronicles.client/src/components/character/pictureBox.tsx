import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * The bordered box around every picture of a species or item, and every portrait. Its size doesn't depend on the picture, so nothing around
 * it moves when the picture changes. A picture is scaled to fit inside without cutting it off or distorting it, and a
 * click shows it at its own size. Without a picture the box shows a placeholder, and nothing while one is loading.
 */
export function PictureBox({ picture, loading = false, placeholder = <UserRound className="w-16 h-16 text-black/40" aria-hidden /> }: {
    picture?: { src: string; alt: string; onError?: () => void };
    loading?: boolean;
    placeholder?: ReactNode;
}) {
    const [enlarged, setEnlarged] = useState(false);
    if (!picture) return <div className="picture-box">{!loading && placeholder}</div>;
    const { src, alt, onError } = picture;
    return <div className="picture-box">
        <button type="button" className="w-full h-full cursor-zoom-in" title="Show the full picture" onClick={() => setEnlarged(true)}>
            <img key={src} src={src} alt={alt} onError={onError} />
        </button>
        {/* In the body, because the panels around the box would cut it off. */}
        {enlarged && createPortal(<div role="dialog" aria-modal="true" aria-label={alt} className="modal-backdrop p-4 cursor-zoom-out"
            onClick={() => setEnlarged(false)} onKeyDown={event => { if (event.key === 'Escape') setEnlarged(false); }}>
            <img src={src} alt={alt} className="picture-full" />
            <Button size="icon" variant="secondary" aria-label="Close" autoFocus className="absolute top-4 right-4"><X /></Button>
        </div>, document.body)}
    </div>;
}
