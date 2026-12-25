import React from 'react';
import * as dI from '@/components/ui/diceIcons';
import { JSX } from 'react/jsx-runtime';
import { BookList } from '@/components/ui/bookList';
import { splitPageReferences } from '@/lib/sourceBooks';

interface FormattedDescriptionProps {
    description: string;
}

// Descriptions use OggDude's markup, as his data editor's help lists it: dice and symbol codes in square brackets,
// style tags ([B] bold, [I] italics, [H1]-[H4] headers, [S1]-[S10] text size, font tags), [P] and [BR], and some HTML.

/** Dice and symbol icons by OggDude's short code. */
const ICONS: Record<string, () => JSX.Element> = {
    AB: dI.abilityIcon,
    AD: dI.advantageIcon,
    BO: dI.boostIcon,
    CH: dI.challengeIcon,
    DA: dI.darkSideIcon,
    DE: dI.despairIcon,
    DI: dI.difficultyIcon,
    FP: dI.forcePointIcon,
    FA: dI.failureIcon,
    FO: dI.forceIcon,
    LI: dI.lightSideIcon,
    PR: dI.proficiencyIcon,
    RS: dI.removeSetbackIcon,
    RE: dI.restrictedIcon,
    SE: dI.setbackIcon,
    SU: dI.successIcon,
    TH: dI.threatIcon,
    TR: dI.triumphIcon,
    DD: dI.addDifficultyIcon,
    UD: dI.upgradeDifficultyIcon,
    CT: dI.canThreatIcon,
};

/** The long names of the same codes. */
const LONG_NAMES: Record<string, string> = {
    ABILITY: 'AB', ADVANTAGE: 'AD', BOOST: 'BO', CHALLENGE: 'CH', DARK: 'DA', DESPAIR: 'DE', DIFFICULTY: 'DI',
    FORCEPOINT: 'FP', FAILURE: 'FA', FORCE: 'FO', LIGHT: 'LI', PROFICIENCY: 'PR', REMSETBACK: 'RS', RESTRICTED: 'RE',
    SETBACK: 'SE', SUCCESS: 'SU', THREAT: 'TH', TRIUMPH: 'TR', ADDDIFFICULTY: 'DD', UPDIFFICULTY: 'UD', CANTHREAT: 'CT',
};

/**
 * The icon for a symbol code, short or long, in any letter case ([Bo] occurs in the data). A trailing I asks for
 * OggDude's inverse symbol, meant for dark backgrounds; descriptions here sit on light backgrounds, so it is the same icon.
 */
export function symbolIcon(code: string): (() => JSX.Element) | undefined {
    const resolve = (value: string) => ICONS[LONG_NAMES[value] ?? value];
    const upper = code.toUpperCase();
    return resolve(upper) ?? (upper.length > 2 && upper.endsWith('I') ? resolve(upper.slice(0, -1)) : undefined);
}

interface Style {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    header: number;
    /** [S3] is normal size; each step is 0.2em. */
    scale: number;
}

const FONT_TAGS = new Set(['TEUT', 'SW', 'AURE', 'SYM', 'MIS', 'ELEK']);
const HEADER_CLASSES = ['', 'text-xl font-bold', 'text-lg font-bold', 'font-semibold uppercase', 'font-semibold'];

/** Applies a style tag and returns true, or returns false when the tag is not a style tag. Start and end tags differ in case. */
function applyStyleTag(tag: string, style: Style): boolean {
    const toggles: Record<string, [keyof Pick<Style, 'bold' | 'italic' | 'underline'>, boolean]> = {
        B: ['bold', true], b: ['bold', false], I: ['italic', true], i: ['italic', false], U: ['underline', true], u: ['underline', false],
    };
    if (toggles[tag]) {
        style[toggles[tag][0]] = toggles[tag][1];
        return true;
    }
    const header = /^([Hh])([1-4])$/.exec(tag);
    if (header) {
        style.header = header[1] === 'H' ? Number(header[2]) : 0;
        return true;
    }
    const scale = /^[Ss]([1-9]|10)$/.exec(tag);
    if (scale) {
        style.scale = Number(scale[1]);
        return true;
    }
    // OggDude's fonts (Teuton, Star Wars, Aurebesh…) aren't available here, so their text shows in the normal font.
    return FONT_TAGS.has(tag.toUpperCase());
}

function styled(node: React.ReactNode, style: Style, key: string): React.ReactNode {
    let result = node;
    if (style.underline) result = <u>{result}</u>;
    if (style.italic) result = <em>{result}</em>;
    if (style.bold) result = <strong>{result}</strong>;
    if (style.header) result = <span className={HEADER_CLASSES[style.header]}>{result}</span>;
    if (style.scale !== 3) result = <span style={{ fontSize: `${1 + (style.scale - 3) * 0.2}em` }}>{result}</span>;
    return <React.Fragment key={key}>{result}</React.Fragment>;
}

/** The HTML that descriptions use. Attributes are dropped; other tags are left out and their text kept. */
const HTML_TAGS: Record<string, string> = {
    ul: 'list-disc pl-5', ol: 'list-decimal pl-5', li: '', table: 'my-1', thead: '', tbody: '', tr: '', td: 'pr-3 align-top',
    th: 'pr-3 text-left', div: '', span: '', b: 'font-bold', strong: 'font-bold', i: 'italic', em: 'italic', u: 'underline',
};
const VOID_TAGS = new Set(['br', 'hr']);
const IMPLIED_END: Record<string, { ends: string[]; within: string[] }> = {
    li: { ends: ['li'], within: ['ul', 'ol'] },
    tr: { ends: ['tr', 'td', 'th'], within: ['table', 'thead', 'tbody'] },
    td: { ends: ['td', 'th'], within: ['tr'] },
    th: { ends: ['td', 'th'], within: ['tr'] },
};

interface HtmlNode {
    tag: string;
    children: React.ReactNode[];
}

/** Turns a description into React nodes: symbols become icons, tags become formatting, unknown codes stay as written. */
export function formatDescription(description: string): React.ReactNode[] {
    const text = (description ?? '').trim().replace(/^(\[P\]\s*)+|(\s*\[P\])+$/g, '');
    const root: HtmlNode = { tag: '', children: [] };
    const stack: HtmlNode[] = [root];
    const style: Style = { bold: false, italic: false, underline: false, header: 0, scale: 3 };
    const tokenRegex = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>|\[([A-Za-z0-9]+)\]/g;
    let lastIndex = 0;
    let key = 0;
    let match: RegExpExecArray | null;
    const add = (node: React.ReactNode) => stack[stack.length - 1].children.push(node);
    const addText = (node: React.ReactNode) => add(styled(node, style, `t${key++}`));
    const close = (index: number) => {
        while (stack.length - 1 >= index) {
            const node = stack.pop()!;
            const Tag = node.tag as keyof JSX.IntrinsicElements;
            stack[stack.length - 1].children.push(<Tag key={`h${key++}`} className={HTML_TAGS[node.tag] || undefined}>{node.children}</Tag>);
        }
    };

    while ((match = tokenRegex.exec(text)) !== null) {
        const [full, closing, htmlTag, code] = match;
        if (match.index > lastIndex) addText(text.slice(lastIndex, match.index));
        lastIndex = match.index + full.length;
        if (htmlTag) {
            const tag = htmlTag.toLowerCase();
            if (VOID_TAGS.has(tag)) add(tag === 'br' ? <br key={`b${key++}`} /> : <hr key={`b${key++}`} />);
            else if (tag in HTML_TAGS) {
                if (!closing) {
                    // As in HTML, a new list item or table row or cell ends an open one; the data leaves </li> out.
                    const scope = IMPLIED_END[tag];
                    if (scope) {
                        const tags = stack.map(node => node.tag);
                        const open = Math.max(...scope.ends.map(item => tags.lastIndexOf(item)));
                        if (open > 0 && open > Math.max(...scope.within.map(item => tags.lastIndexOf(item)))) close(open);
                    }
                    stack.push({ tag, children: [] });
                }
                else {
                    const index = stack.map(node => node.tag).lastIndexOf(tag);
                    if (index > 0) close(index);
                }
            }
            continue;
        }
        if (applyStyleTag(code, style)) continue;
        if (code === 'P') add(<span key={`p${key++}`} className="block h-2" aria-hidden />);
        else if (code.toUpperCase() === 'BR') add(<br key={`b${key++}`} />);
        else {
            const icon = symbolIcon(code);
            addText(icon ? <span className="whitespace-nowrap">{icon()}</span> : full);
        }
    }
    if (lastIndex < text.length) addText(text.slice(lastIndex));
    close(1);
    return root.children;
}

//TODO: Add tooltips to icons.
export function FormattedDescription({ description }: FormattedDescriptionProps) {
    const { before, books, after } = splitPageReferences(description ?? '');
    if (books.length === 0) return <div>{formatDescription(description)}</div>;
    return <div className="space-y-1">
        {before && <div>{formatDescription(before)}</div>}
        <BookList books={books} />
        {after && <div>{formatDescription(after)}</div>}
    </div>;
}