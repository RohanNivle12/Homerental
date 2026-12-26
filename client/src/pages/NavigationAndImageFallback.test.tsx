// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { Navbar } from '../components/common/Navbar';
import { PropertyCard } from '../components/property/PropertyCard';
import { FALLBACK_PROPERTY_IMAGE } from '../services/api';

let mockAuthValue: any = {
  user: null,
  isAuthenticated: false,
  isTenant: false,
  isOwner: false,
  isAdmin: false,
  unreadNotifications: 0,
  setUnreadNotifications: vi.fn(),
  logout: vi.fn(),
  isFavorite: () => false,
  toggleFavorite: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthValue,
}));

describe('Navbar Unified Navigation & Image Fallback Resilience', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows Home, Explore Properties, Post Property, and unified user links for authenticated TENANT', () => {
    mockAuthValue = {
      ...mockAuthValue,
      user: { id: 'u1', fullName: 'Asha Deshmukh', email: 'asha@test.local', role: 'TENANT' },
      isAuthenticated: true,
      isTenant: true,
      isOwner: false,
      isAdmin: false,
    };

    render(
      <MemoryRouter initialEntries={['/search']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /^Home$/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Explore Properties/i })).toHaveAttribute('href', '/search');
    expect(screen.getByRole('link', { name: /My Properties/i })).toHaveAttribute('href', '/dashboard/owner');
    expect(screen.getByRole('link', { name: /Post Property/i })).toHaveAttribute(
      'href',
      '/dashboard/owner/create-listing'
    );

    // Open user menu dropdown and verify Admin Dashboard is NOT shown while Favorites/Inquiries/Profile ARE shown
    fireEvent.click(screen.getByRole('button', { name: /Asha/i }));
    expect(screen.getByRole('link', { name: /^Favorites$/i })).toHaveAttribute(
      'href',
      '/dashboard/tenant?tab=favorites'
    );
    expect(screen.getByRole('link', { name: /^Inquiries$/i })).toHaveAttribute(
      'href',
      '/dashboard/tenant?tab=inquiries'
    );
    expect(screen.getByRole('link', { name: /^Profile$/i })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('link', { name: /Admin Dashboard/i })).not.toBeInTheDocument();
  });

  it('shows Admin Dashboard link ONLY for ADMIN accounts', () => {
    mockAuthValue = {
      ...mockAuthValue,
      user: { id: 'a1', fullName: 'System Admin', email: 'admin@homefinder.com', role: 'ADMIN' },
      isAuthenticated: true,
      isTenant: false,
      isOwner: false,
      isAdmin: true,
    };

    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /System/i }));
    expect(screen.getByRole('link', { name: /Admin Dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard/admin'
    );
  });

  it('replaces broken property card image URL with FALLBACK_PROPERTY_IMAGE on error', async () => {
    const sampleProperty: any = {
      id: 'prop-1',
      title: 'Broken Img Home',
      propertyType: 'APARTMENT',
      furnishing: 'SEMI_FURNISHED',
      locality: 'CIDCO',
      city: 'Nanded',
      monthlyRent: 10000,
      bedrooms: 2,
      bathrooms: 2,
      area: 900,
      status: 'AVAILABLE',
      images: [{ id: 'img-1', url: '/uploads/missing_ephemeral_file.jpg', isPrimary: true, order: 0 }],
    };

    render(
      <MemoryRouter>
        <PropertyCard property={sampleProperty} />
      </MemoryRouter>
    );

    const img = screen.getByAltText('Broken Img Home') as HTMLImageElement;
    fireEvent.error(img);

    await waitFor(() => {
      expect(img.src).toBe(FALLBACK_PROPERTY_IMAGE);
    });
  });
});
