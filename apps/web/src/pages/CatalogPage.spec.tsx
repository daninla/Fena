import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CatalogPage } from './CatalogPage';

describe('CatalogPage', () => {
  it('has a page heading', () => {
    render(<CatalogPage />);

    expect(screen.queryByRole('heading', { level: 1, name: 'Catalogue' })).toBeInTheDocument();
  });
});
