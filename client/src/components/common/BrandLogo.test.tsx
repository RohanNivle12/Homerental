// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { BrandLogo } from './BrandLogo';

describe('BrandLogo', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders official logo image with required alt text, aspect ratio class, and homepage link', () => {
    render(
      <MemoryRouter>
        <BrandLogo size="md" surface="light" />
      </MemoryRouter>
    );

    const img = screen.getByAltText('HomeFinder - Premium Property Rental Platform') as HTMLImageElement;
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toBe('/images/homefinder-logo.png');
    expect(img.className).toContain('object-contain');

    const link = screen.getByRole('link', { name: /HomeFinder Homepage/i });
    expect(link).toHaveAttribute('href', '/');
  });
});
