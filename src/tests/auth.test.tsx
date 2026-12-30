/**
 * L1 Tests — Auth Components
 * Tests login form rendering, validation, and submission behaviour.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import LoginForm from '../components/auth/LoginForm';

// Mock AuthContext
const mockSignIn = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    user: null,
    loading: false,
  }),
}));

const renderWithRouter = (ui: React.ReactElement) =>
  render(<BrowserRouter>{ui}</BrowserRouter>);

describe('LoginForm', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
  });

  it('renders email and password fields', () => {
    renderWithRouter(<LoginForm onToggleMode={vi.fn()} />);
    expect(screen.getByPlaceholderText(/email/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/password/i)).toBeInTheDocument();
  });

  it('renders sign in button', () => {
    renderWithRouter(<LoginForm onToggleMode={vi.fn()} />);
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });

  it('calls signIn with correct credentials on submit', async () => {
    mockSignIn.mockResolvedValueOnce({ error: null });
    renderWithRouter(<LoginForm onToggleMode={vi.fn()} />);

    await userEvent.type(screen.getByPlaceholderText(/email/i), 'arjun@patient.com');
    await userEvent.type(screen.getByPlaceholderText(/password/i), 'Test@1234');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith('arjun@patient.com', 'Test@1234');
    });
  });

  it('calls signIn and handles failed login without crash', async () => {
    mockSignIn.mockResolvedValueOnce({ error: 'Invalid credentials' });
    renderWithRouter(<LoginForm onToggleMode={vi.fn()} />);

    await userEvent.type(screen.getByPlaceholderText(/email/i), 'wrong@email.com');
    await userEvent.type(screen.getByPlaceholderText(/password/i), 'wrongpass');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith('wrong@email.com', 'wrongpass');
    });
  });
});
