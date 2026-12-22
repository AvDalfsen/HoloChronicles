import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { ErrorBoundary } from './components/ui/errorBoundary';
import { ThemeProvider } from './components/ui/theme-context';
import { removeOutdatedDataCaches } from './pages/utils/fetcher';

void removeOutdatedDataCaches();

const rootElement = document.getElementById('root');
if (rootElement) {
    createRoot(rootElement).render(
        <StrictMode>
            <ThemeProvider>
                <BrowserRouter>
                    <ErrorBoundary>
                        <App />
                    </ErrorBoundary>
                </BrowserRouter>
            </ThemeProvider>
        </StrictMode>
    );
} else {
    throw new Error("Root element not found");
}