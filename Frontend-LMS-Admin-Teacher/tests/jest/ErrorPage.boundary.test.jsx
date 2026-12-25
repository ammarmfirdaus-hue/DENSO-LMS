import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ErrorBoundary } from '../../src/components/ErrorPage';

function BrokenChild() {
  throw new Error('Crash simulasi komponen');
}

describe('ErrorBoundary', () => {
  test('catches render errors and displays fallback recovery view', () => {
    const spyErr = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <MemoryRouter>
          <ErrorBoundary>
            <BrokenChild />
          </ErrorBoundary>
        </MemoryRouter>
      );

      expect(screen.getByText('Kesalahan Aplikasi')).toBeTruthy();
      const homeLink = document.querySelector('a, button');
      if (homeLink) fireEvent.click(homeLink);
    } finally {
      spyErr.mockRestore();
    }
  });
});
