import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ComingSoon from './ComingSoon';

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

describe('ComingSoon', () => {
  it('shows the title, the badge, the description and back links', () => {
    act(() =>
      root.render(
        <MemoryRouter>
          <ComingSoon title="Сповіщення" description="Скоро буде" backTo="/profile" />
        </MemoryRouter>,
      ),
    );

    expect(container.querySelector('h1')?.textContent).toBe('Сповіщення');
    expect(container.textContent).toContain('Скоро');
    expect(container.textContent).toContain('Скоро буде');
    const backLinks = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(backLinks).toEqual(['/profile', '/profile']);
  });
});
