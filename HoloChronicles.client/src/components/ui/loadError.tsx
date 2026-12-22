import { Button } from './button';

/** Why game data didn't load, with a button that requests the failed data again. Shows nothing when all of it loaded. */
export function LoadError({ sources }: { sources: readonly { error: string | null; retry: () => void }[] }) {
    const failed = sources.filter(source => source.error);
    if (failed.length === 0) return null;
    return <div role="alert" className="space-y-2">
        <p className="error-text">{failed[0].error}</p>
        <Button variant="outline" size="sm" onClick={() => failed.forEach(source => source.retry())}>Try again</Button>
    </div>;
}
