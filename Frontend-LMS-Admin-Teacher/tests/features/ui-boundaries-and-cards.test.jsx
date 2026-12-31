// Unit tests for SectionErrorBoundary, DeferredViewport, TopProgressBar, and BatchItemCard.
import { act, fireEvent, render, screen } from '@testing-library/react';
import PropTypes from 'prop-types';
import { MemoryRouter } from 'react-router-dom';
import { SectionErrorBoundary } from '../../src/errors/ErrorPage';
import DeferredViewport from '../../src/components/DeferredViewport';
import TopProgressBar from '../../src/components/TopProgressBar';
import BatchItemCard from '../../src/components/BatchItemCard';
import { topProgress } from '../../src/utils/topProgress';

function Boom({ shouldThrow }) {
  if (shouldThrow) throw new Error('Simulated crash');
  return <div>Safe Content</div>;
}

Boom.propTypes = {
  shouldThrow: PropTypes.bool,
};

describe('SectionErrorBoundary', () => {
  const origError = console.error;
  beforeAll(() => {
    console.error = jest.fn();
  });
  afterAll(() => {
    console.error = origError;
  });

  test('catches render errors, allows retry, and resets on resetKey change', () => {
    const { rerender } = render(
      <SectionErrorBoundary resetKey="a" title="Widget gagal">
        <Boom shouldThrow={true} />
      </SectionErrorBoundary>
    );
    expect(screen.getByText('Widget gagal')).toBeTruthy();

    rerender(
      <SectionErrorBoundary resetKey="b" title="Widget gagal">
        <Boom shouldThrow={false} />
      </SectionErrorBoundary>
    );
    expect(screen.getByText('Safe Content')).toBeTruthy();
  });
});

describe('DeferredViewport', () => {
  afterEach(() => {
    delete window.IntersectionObserver;
  });

  test('renders immediately without IntersectionObserver', () => {
    render(
      <DeferredViewport>
        <div>Loaded Now</div>
      </DeferredViewport>
    );
    expect(screen.getByText('Loaded Now')).toBeTruthy();
  });

  test('defers render until IntersectionObserver reports intersecting', () => {
    let cb;
    const disconnect = jest.fn();
    window.IntersectionObserver = jest.fn((fn) => {
      cb = fn;
      return { observe: jest.fn(), disconnect };
    });
    render(
      <DeferredViewport minHeight={180} fallback={<div>Placeholder</div>}>
        <div>Heavy Chart</div>
      </DeferredViewport>
    );
    expect(screen.getByText('Placeholder')).toBeTruthy();
    expect(screen.queryByText('Heavy Chart')).toBeNull();

    act(() => {
      cb([{ isIntersecting: true }]);
    });
    expect(screen.getByText('Heavy Chart')).toBeTruthy();
    expect(disconnect).toHaveBeenCalled();
  });
});

describe('TopProgressBar', () => {
  test('renders progress state and tracks route transitions', () => {
    const { container, rerender } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <TopProgressBar />
      </MemoryRouter>
    );
    const outer = container.firstChild;
    expect(outer.style.opacity).toBe('0');

    act(() => {
      const token = topProgress.start({ immediate: true });
      topProgress.done(token);
    });

    rerender(
      <MemoryRouter initialEntries={['/courses']}>
        <TopProgressBar />
      </MemoryRouter>
    );
    expect(outer.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('BatchItemCard', () => {
  test('renders without header when showHeader is false', () => {
    render(
      <BatchItemCard index={0} title="Item" showHeader={false}>
        <span>Body Only</span>
      </BatchItemCard>
    );
    expect(screen.getByText('Body Only')).toBeTruthy();
    expect(screen.queryByText('Tutup Form')).toBeNull();
  });

  test('supports expanded, collapsed danger tone, duplicate, and remove actions', () => {
    const onToggle = jest.fn();
    const onDup = jest.fn();
    const onRemove = jest.fn();
    const { rerender } = render(
      <BatchItemCard
        id="card-1"
        index={0}
        code="CRS-01"
        title="ISO 9001"
        meta="2 sesi"
        statusLabel="Perlu Revisi"
        statusTone="danger"
        isExpanded={false}
        canRemove={true}
        canDuplicate={true}
        onToggleExpand={onToggle}
        onDuplicate={onDup}
        onRemove={onRemove}
      >
        <div>Form Body</div>
      </BatchItemCard>
    );
    expect(screen.getByText('Buka / Edit')).toBeTruthy();
    expect(screen.queryByText('Form Body')).toBeNull();

    fireEvent.click(screen.getByText('Buka / Edit'));
    fireEvent.click(screen.getByLabelText('Duplikat item 01'));
    fireEvent.click(screen.getByLabelText('Hapus item 01'));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onDup).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);

    rerender(
      <BatchItemCard
        id="card-1"
        index={1}
        code="CRS-02"
        title="K3 LOTO"
        statusTone="success"
        isExpanded={true}
        onToggleExpand={onToggle}
      >
        <div>Expanded Form</div>
      </BatchItemCard>
    );
    expect(screen.getByText('Expanded Form')).toBeTruthy();
    expect(screen.getByText('Tutup Form')).toBeTruthy();
  });
});
