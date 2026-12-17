// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { PropertyReviewsSection } from './PropertyReviewsSection';
import { reviewApi } from '../../services/api';

vi.mock('../../services/api', () => ({
  reviewApi: {
    getPropertyReviews: vi.fn(),
    createReview: vi.fn(),
    updateReview: vi.fn(),
    deleteReview: vi.fn(),
    toggleHelpful: vi.fn(),
    reportReview: vi.fn(),
    uploadPhotos: vi.fn(),
  },
  resolveImageUrl: (u?: string | null) => u || '',
}));

describe('PropertyReviewsSection', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty state when property has no reviews and allows authenticated tenant to submit', async () => {
    (reviewApi.getPropertyReviews as any).mockResolvedValue({
      reviews: [],
      stats: {
        totalReviews: 0,
        averageRating: 0,
        verifiedCount: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        categoryAverages: { condition: 0, location: 0, cleanliness: 0, communication: 0, value: 0 },
      },
      viewerContext: {
        isAuthenticated: true,
        isOwner: false,
        hasReviewed: false,
        canReview: true,
        isVerifiedTenant: true,
        verifiedVia: 'COMPLETED_VISIT',
      },
      pagination: { total: 0, page: 1, limit: 6, totalPages: 1 },
    });

    (reviewApi.createReview as any).mockResolvedValue({
      review: { id: 'rev-1', overallRating: 5 },
      stats: {
        totalReviews: 1,
        averageRating: 5,
        verifiedCount: 1,
        distribution: { 5: 1, 4: 0, 3: 0, 2: 0, 1: 0 },
        categoryAverages: { condition: 5, location: 5, cleanliness: 5, communication: 5, value: 5 },
      },
    });

    render(
      <MemoryRouter>
        <PropertyReviewsSection propertyId="prop-1" propertyTitle="Sunrise Villa" />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('No Reviews Yet')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Write a Review'));
    const textarea = screen.getByPlaceholderText(/Share details about the neighborhood/i);
    fireEvent.change(textarea, {
      target: { value: 'Clean property with great ventilation and responsive landlord.' },
    });
    fireEvent.click(screen.getByText('Publish Review'));

    await waitFor(() =>
      expect(reviewApi.createReview).toHaveBeenCalledWith(
        'prop-1',
        expect.objectContaining({
          overallRating: 5,
          comment: 'Clean property with great ventilation and responsive landlord.',
        })
      )
    );
  });

  it('displays real average rating, verified badge, and owner reply', async () => {
    (reviewApi.getPropertyReviews as any).mockResolvedValue({
      reviews: [
        {
          id: 'rev-2',
          propertyId: 'prop-1',
          overallRating: 4,
          conditionRating: 4,
          locationRating: 5,
          cleanlinessRating: 4,
          communicationRating: 4,
          valueRating: 4,
          comment: 'Very convenient locality near metro.',
          photoUrls: [],
          isVerifiedTenant: true,
          helpfulCount: 3,
          viewerMarkedHelpful: false,
          isOwnReview: false,
          reviewerName: 'Rahul M.',
          reply: {
            id: 'rep-1',
            replyText: 'Thank you for visiting our home!',
            ownerName: 'Rajesh Sharma',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      stats: {
        totalReviews: 1,
        averageRating: 4,
        verifiedCount: 1,
        distribution: { 5: 0, 4: 1, 3: 0, 2: 0, 1: 0 },
        categoryAverages: { condition: 4, location: 5, cleanliness: 4, communication: 4, value: 4 },
      },
      viewerContext: {
        isAuthenticated: true,
        isOwner: false,
        hasReviewed: false,
        canReview: true,
        isVerifiedTenant: false,
      },
      pagination: { total: 1, page: 1, limit: 6, totalPages: 1 },
    });

    render(
      <MemoryRouter>
        <PropertyReviewsSection propertyId="prop-1" propertyTitle="Sunrise Villa" />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Rahul M.')).toBeInTheDocument());
    expect(screen.getByText('Verified Tenant')).toBeInTheDocument();
    expect(screen.getByText('Very convenient locality near metro.')).toBeInTheDocument();
    expect(screen.getByText('Thank you for visiting our home!')).toBeInTheDocument();
  });
});
