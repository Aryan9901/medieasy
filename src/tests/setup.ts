import '@testing-library/jest-dom';

// Mock framer-motion to avoid AbortError from animation cleanup in test env
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, {
    get: (_target, tag) => {
      const { forwardRef, createElement } = require('react');
      return forwardRef((props: Record<string, unknown>, ref: unknown) =>
        createElement(String(tag), { ...props, ref })
      );
    },
  }),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  useAnimation: () => ({ start: vi.fn(), stop: vi.fn() }),
  useInView: () => true,
}));
