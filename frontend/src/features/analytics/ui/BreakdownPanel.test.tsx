import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BreakdownPanel } from './BreakdownPanel';

describe('geographic analytics attribution', () => {
  it('attributes location data even for an empty dataset', () => {
    render(<BreakdownPanel title="Locations" breakdown={{ dimension: 'locations', items: [] }} />);
    expect(screen.getByRole('link', { name: 'IP Geolocation by DB-IP' })).toHaveAttribute('href', 'https://db-ip.com');
    expect(screen.getByText(/Unknown includes visits without location data/)).toBeInTheDocument();
  });

  it('keeps unrelated breakdowns free of location attribution', () => {
    render(<BreakdownPanel title="Browsers" breakdown={{ dimension: 'browsers', items: [] }} />);
    expect(screen.queryByRole('link', { name: 'IP Geolocation by DB-IP' })).not.toBeInTheDocument();
  });
});
