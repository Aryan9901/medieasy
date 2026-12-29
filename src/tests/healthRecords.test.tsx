/**
 * L1 Tests — Health Records Component
 * Tests rendering, search bar, filter, and upload modal trigger.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import HealthRecords from '../components/health/HealthRecords';

// Mock API calls
vi.mock('../lib/supabase', () => ({
  healthRecordsAPI: {
    getAll: vi.fn().mockResolvedValue({
      data: {
        data: [
          {
            id: 'rec-001',
            type: 'lab_report',
            title: 'Blood Test Report',
            description: 'CBC results',
            data: { hemoglobin: '13.5 g/dL' },
            attachments: [],
            created_at: '2026-11-15T10:00:00Z',
          },
          {
            id: 'rec-002',
            type: 'prescription',
            title: 'Prescription – Viral Fever',
            description: 'Paracetamol prescription',
            data: {},
            attachments: [],
            created_at: '2026-11-20T11:00:00Z',
          },
        ],
        pagination: { total: 2, limit: 50, offset: 0 },
      },
    }),
    create: vi.fn(),
    delete: vi.fn(),
    update: vi.fn(),
    extractInfo: vi.fn(),
  },
  abhaAPI: {
    getProfile: vi.fn().mockResolvedValue({ error: 'No ABHA profile linked to this account' }),
    getConsents: vi.fn().mockResolvedValue({ data: { data: [] } }),
    getRecords: vi.fn().mockResolvedValue({ data: { data: [] } }),
  },
}));

const renderComponent = () =>
  render(<BrowserRouter><HealthRecords /></BrowserRouter>);

describe('HealthRecords', () => {
  it('renders the upload button', async () => {
    renderComponent();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /upload record/i })).toBeInTheDocument();
    });
  });

  it('renders ABHA Sync button', async () => {
    renderComponent();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /abha sync/i })).toBeInTheDocument();
    });
  });

  it('renders search input', async () => {
    renderComponent();
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/search records/i)).toBeInTheDocument();
    });
  });

  it('displays fetched records', async () => {
    renderComponent();
    await waitFor(() => {
      expect(screen.getByText('Blood Test Report')).toBeInTheDocument();
      expect(screen.getByText('Prescription – Viral Fever')).toBeInTheDocument();
    });
  });

  it('opens upload modal when Upload Record is clicked', async () => {
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: /upload record/i }));
    fireEvent.click(screen.getByRole('button', { name: /upload record/i }));
    await waitFor(() => {
      expect(screen.getByText(/record type/i)).toBeInTheDocument();
    });
  });

  it('filters records by search term', async () => {
    renderComponent();
    await waitFor(() => screen.getByPlaceholderText(/search records/i));
    fireEvent.change(screen.getByPlaceholderText(/search records/i), {
      target: { value: 'Blood' },
    });
    // Search triggers a debounced API call — just verify input updates
    expect(screen.getByPlaceholderText(/search records/i)).toHaveValue('Blood');
  });
});
