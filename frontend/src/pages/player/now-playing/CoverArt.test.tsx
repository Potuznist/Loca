import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import CoverArt from './CoverArt';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
});

describe('CoverArt', () => {
  it('shows the image when src is set', () => {
    act(() => root.render(<CoverArt src="https://cdn/a.jpg" alt="cover" className="h-10" />));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn/a.jpg');
  });

  it('shows the placeholder without src', () => {
    act(() => root.render(<CoverArt src={null} alt="cover" className="h-10" />));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('cover');
  });

  it('falls back on load error and retries for a new src', () => {
    act(() => root.render(<CoverArt src="https://cdn/broken.jpg" alt="cover" className="h-10" />));
    act(() => {
      container.querySelector('img')!.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[role="img"]')).not.toBeNull();

    act(() => root.render(<CoverArt src="https://cdn/b.jpg" alt="cover" className="h-10" />));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn/b.jpg');
  });
});
