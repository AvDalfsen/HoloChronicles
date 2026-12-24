import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortraitEditor } from '@/components/character/portraitEditor';
import { SpeciesPicture } from '@/components/character/speciesPicture';
import { useCharacterStore } from '@/stores/characterStore';
import { deletePortrait, loadPortrait, PortraitError, savePortrait } from '@/stores/portraitStorage';
import { humanSpecies } from '../../fixtures/character';

vi.mock('@/stores/portraitStorage', async importOriginal => ({
    ...await importOriginal<typeof import('@/stores/portraitStorage')>(),
    savePortrait: vi.fn(), loadPortrait: vi.fn(), deletePortrait: vi.fn(),
}));

const pick = () => fireEvent.change(screen.getByLabelText('Portrait file'), { target: { files: [new File(['art'], 'art.png', { type: 'image/png' })] } });

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter('Leia');
    vi.mocked(savePortrait).mockResolvedValue('picture');
    vi.mocked(loadPortrait).mockResolvedValue(new Blob(['art']));
    URL.createObjectURL = vi.fn(() => 'blob:picture');
    URL.revokeObjectURL = vi.fn();
    render(<PortraitEditor species={humanSpecies} />);
});

describe('the portrait on Character Details', () => {
    it('takes the place of the species picture until it is removed', async () => {
        expect(screen.getByRole('img', { name: 'Human' })).toBeInTheDocument();
        pick();
        expect(await screen.findByRole('img', { name: 'Portrait of Leia' })).toHaveAttribute('src', 'blob:picture');
        expect(screen.queryByRole('img', { name: 'Human' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
        expect(await screen.findByRole('img', { name: 'Human' })).toBeInTheDocument();
        expect(deletePortrait).toHaveBeenCalledWith('picture');
    });

    it('opens in full, and closes with a click or Escape', async () => {
        pick();
        const portrait = await screen.findByRole('button', { name: 'Portrait of Leia' });
        fireEvent.click(portrait);
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(portrait);
        fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('shows why a file is refused', async () => {
        vi.mocked(savePortrait).mockRejectedValue(new PortraitError('Not a picture.'));
        pick();
        expect(await screen.findByRole('alert')).toHaveTextContent('Not a picture.');
        expect(screen.getByRole('button', { name: 'Add portrait' })).toBeEnabled();
    });
});

describe('the picture of a species', () => {
    it('opens in full too, and leaves an empty box when there is none', () => {
        const { container } = render(<SpeciesPicture species={{ ...humanSpecies, key: 'DROID', name: 'Droid' }} />);
        fireEvent.click(screen.getByRole('button', { name: 'Droid' }));
        expect(screen.getByRole('dialog', { name: 'Droid' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        fireEvent.error(screen.getByRole('img', { name: 'Droid' }));
        expect(screen.queryByRole('button', { name: 'Droid' })).toBeNull();
        expect(container.querySelector('.picture-box')).toBeInTheDocument();
    });
});
