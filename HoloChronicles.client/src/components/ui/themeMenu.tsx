import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/components/ui/theme-context';
import { THEMES } from '@/components/ui/themes';

const GROUPS = [
    { label: 'Dark', themes: THEMES.filter(theme => theme.dark) },
    { label: 'Light', themes: THEMES.filter(theme => !theme.dark) },
];

/**
 * The theme picker in the top bar. Each entry is shown in its own theme's colours. Picking one leaves the menu open, so
 * themes can be compared quickly; a press outside or Escape closes it.
 */
export function ThemeMenu() {
    const { theme, setTheme } = useTheme();
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const current = THEMES.find(item => item.key === theme)!;
    const options = () => Array.from(rootRef.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));

    useEffect(() => {
        if (!open) return;
        rootRef.current!.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
        const closeOutside = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, [open]);

    const close = () => {
        setOpen(false);
        buttonRef.current?.focus();
    };
    const onKeyDown = (event: KeyboardEvent) => {
        const items = options();
        const index = items.indexOf(document.activeElement as HTMLElement);
        const target = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1,
        }[event.key];
        if (target !== undefined) {
            event.preventDefault();
            items[target].focus();
        } else if (event.key === 'Escape') close();
        else if (event.key === 'Tab') setOpen(false);
    };

    return <div ref={rootRef} className="relative">
        <Button ref={buttonRef} variant="onPrimary" size="sm" aria-haspopup="menu" aria-expanded={open}
            aria-label={`Theme: ${current.name}`} title={`Theme: ${current.name}`} onClick={() => setOpen(!open)}>
            <Palette /><ChevronDown />
        </Button>
        {open && <div role="menu" aria-label="Theme" className="theme-menu" onKeyDown={onKeyDown}>
            {GROUPS.map(group => <div key={group.label} role="group" aria-label={group.label} className="space-y-1">
                <div aria-hidden className="theme-menu-heading">{group.label}</div>
                {group.themes.map(({ key, name, dark }) => <button key={key} type="button" role="menuitemradio" tabIndex={-1}
                    aria-checked={key === theme} data-theme={key} className={`theme-option ${dark ? 'dark' : ''}`}
                    onClick={() => setTheme(key)}>
                    <span aria-hidden className="theme-swatch" />
                    <span className="flex-1">{name}</span>
                    {key === theme && <Check aria-hidden className="w-4 h-4" />}
                </button>)}
            </div>)}
        </div>}
    </div>;
}
