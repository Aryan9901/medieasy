import '@testing-library/jest-dom';
import { vi } from 'vitest';
import React from 'react';

// Mock framer-motion to avoid AbortError from animation cleanup in test env
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, {
    get: (_target: object, tag: string) => {
      return React.forwardRef((props: Record<string, unknown>, ref: unknown) =>
        React.createElement(tag, { ...props, ref })
      );
    },
  }),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  useAnimation: () => ({ start: vi.fn(), stop: vi.fn() }),
  useInView: () => true,
}));
