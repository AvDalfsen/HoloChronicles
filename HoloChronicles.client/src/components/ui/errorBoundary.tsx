import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './button';
import { downloadRawCharacter } from '@/stores/characterFiles';
import { useCharacterStore } from '@/stores/characterStore';

/**
 * Shows a message instead of an empty page when something inside it crashes. React can only catch this in a class
 * component. Give it a `key` that changes with the page, so that another page gets a fresh start.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('A page crashed:', error, info.componentStack);
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return <div role="alert" className="max-w-xl space-y-4 p-4">
            <h1 className="page-title">Something went wrong on this page</h1>
            <p>Reloading may help. If it keeps happening, you can download your character and start a new one from
                the <a href="/character" className="link">character builder's start page</a>.</p>
            <div className="flex flex-wrap gap-3">
                <Button onClick={() => window.location.reload()}>Reload the page</Button>
                <Button variant="outline" onClick={() => downloadRawCharacter(useCharacterStore.getState().character)}>Download character</Button>
            </div>
        </div>;
    }
}
