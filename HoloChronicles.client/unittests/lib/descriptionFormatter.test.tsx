import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { FormattedDescription, symbolIcon } from '@/lib/descriptionFormatter';

const icons = (container: HTMLElement) => container.querySelectorAll('svg').length;

describe('FormattedDescription', () => {
    it('shows dice for short codes, long names and any letter case', () => {
        const { container } = render(<FormattedDescription description="Remove [SETBACK] and [SE], add [Bo][BO][BOOST], [ADVANTAGE] or [REMSETBACK][RS]." />);
        expect(icons(container)).toBe(8);
        expect(container.textContent).toBe('Remove  and , add ,  or .');
    });

    it('knows every code of OggDude\'s editor help, and their inverse versions', () => {
        const codes = ['AB', 'AD', 'BO', 'CH', 'DA', 'DE', 'DI', 'FP', 'FA', 'FO', 'LI', 'PR', 'RS', 'RE', 'SE', 'SU', 'TH', 'TR', 'DD', 'UD', 'CT',
            'ABILITY', 'ADVANTAGE', 'BOOST', 'CHALLENGE', 'DARK', 'DESPAIR', 'DIFFICULTY', 'FORCEPOINT', 'FAILURE', 'FORCE', 'LIGHT', 'PROFICIENCY',
            'REMSETBACK', 'RESTRICTED', 'SETBACK', 'SUCCESS', 'THREAT', 'TRIUMPH', 'ADDDIFFICULTY', 'UPDIFFICULTY', 'CANTHREAT'];
        for (const code of codes) {
            expect(symbolIcon(code), code).toBeDefined();
            expect(symbolIcon(code + 'I'), code + 'I').toBe(symbolIcon(code));
        }
        expect(symbolIcon('Engaged')).toBeUndefined();
    });

    it('applies bold, italics, headers and size, and breaks lines', () => {
        const { container } = render(<FormattedDescription description="[H3]Title[h3][B]Bold [SE][b] plain [I]italic[i][BR][S5]big[S3] normal" />);
        expect(container.querySelector('.uppercase')?.textContent).toBe('Title');
        expect(container.querySelector('strong')?.textContent).toBe('Bold ');
        expect(container.querySelector('strong svg')).not.toBeNull();
        expect(container.querySelector('em')?.textContent).toBe('italic');
        expect(container.querySelector('br')).not.toBeNull();
        expect((container.querySelector('span[style]') as HTMLElement).style.fontSize).toBe('1.4em');
        expect(container.textContent).toBe('TitleBold  plain italicbig normal');
    });

    it('drops font tags and leaves unknown codes as written', () => {
        const { container } = render(<FormattedDescription description="[AURE]Aurebesh[aure] at [Engaged] range" />);
        expect(container.textContent).toBe('Aurebesh at [Engaged] range');
    });

    it('renders list HTML without attributes and keeps the text of other tags', () => {
        const { container } = render(<FormattedDescription description={'Uses:[P]<ul><li onclick="x()">One [BO]</li><li>Two</li></ul><font color="red">Red</font>'} />);
        const items = container.querySelectorAll('ul > li');
        expect([...items].map(item => item.textContent)).toEqual(['One ', 'Two']);
        expect(items[0].querySelector('svg')).not.toBeNull();
        expect(items[0].getAttribute('onclick')).toBeNull();
        expect(container.querySelector('font')).toBeNull();
        expect(container.textContent).toContain('Red');
    });

    it('closes HTML the description leaves open', () => {
        const { container } = render(<FormattedDescription description="<ul><li>Open" />);
        expect(container.querySelector('ul > li')?.textContent).toBe('Open');
    });

    it('ends an open list item at the next one, as HTML does', () => {
        const { container } = render(<FormattedDescription description="<ul><li>One<li>Two<ul><li>Inner</ul></ul>" />);
        expect([...container.querySelectorAll('div > ul > li')].map(item => item.firstChild?.textContent)).toEqual(['One', 'Two']);
        expect(container.querySelector('li > li')).toBeNull();
        expect(container.querySelector('ul ul > li')?.textContent).toBe('Inner');
    });
});
