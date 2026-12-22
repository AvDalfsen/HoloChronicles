import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSetting, writeSetting } from '@/lib/browserSettings';

afterEach(() => vi.unstubAllGlobals());

describe('browser settings', () => {
    it('remembers a value', () => {
        writeSetting('example', 'on');
        expect(readSetting('example')).toBe('on');
    });

    it('does without when the browser blocks its storage', () => {
        const refuse = () => { throw new DOMException('Blocked', 'SecurityError'); };
        vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
        expect(() => writeSetting('example', 'off')).not.toThrow();
        expect(readSetting('example')).toBeNull();
    });
});
