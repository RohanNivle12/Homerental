import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Star,
  ShieldCheck,
  ThumbsUp,
  Flag,
  Edit3,
  Trash2,
  MessageSquare,
  Camera,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { reviewApi, resolveImageUrl } from '../../services/api';
import {
  PropertyReview,
  PropertyReviewStats,
  ReviewViewerContext,
} from '../../types';
import { StarRating } from './StarRating';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface PropertyReviewsSectionProps {
  propertyId: string;
  propertyTitle: string;
  onStatsUpdated?: (stats: PropertyReviewStats) => void;
}

const DEFAULT_FORM = {
  overallRating: 5,
  conditionRating: 5,
  locationRating: 5,
  cleanlinessRating: 5,
  communicationRating: 5,
  valueRating: 5,
  comment: '',
  photoUrls: [] as string[],
};

export const PropertyReviewsSection: React.FC<PropertyReviewsSectionProps> = ({
  propertyId,
  propertyTitle,
  onStatsUpdated,
}) => {
  const [reviews, setReviews] = useState<PropertyReview[]>([]);
  const [stats, setStats] = useState<PropertyReviewStats | null>(null);
  const [viewerContext, setViewerContext] = useState<ReviewViewerContext | null>(null);
  const [sort, setSort] = useState<'recent' | 'highest' | 'lowest' | 'helpful'>('recent');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Review form state
  const [showForm, setShowForm] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Report Modal inline state
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Inaccurate or fake review');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewApi.getPropertyReviews(propertyId, { page, limit: 6, sort });
      setReviews(res.reviews || []);
      setStats(res.stats);
      setViewerContext(res.viewerContext);
      setTotalPages(res.pagination?.totalPages || 1);
      if (res.stats) onStatsUpdated?.(res.stats);
    } catch (err: any) {
      setError(err?.message || 'Unable to load property reviews right now.');
    } finally {
      setLoading(false);
    }
  }, [propertyId, page, sort, onStatsUpdated]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleOpenEdit = (review: PropertyReview) => {
    setEditingReviewId(review.id);
    setForm({
      overallRating: review.overallRating,
      conditionRating: review.conditionRating,
      locationRating: review.locationRating,
      cleanlinessRating: review.cleanlinessRating,
      communicationRating: review.communicationRating,
      valueRating: review.valueRating,
      comment: review.comment,
      photoUrls: review.photoUrls || [],
    });
    setFormError(null);
    setShowForm(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    if (form.photoUrls.length + files.length > 5) {
      setFormError('Maximum 5 photos can be attached to one review.');
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    for (const f of files) {
      if (!allowed.includes(f.type)) {
        setFormError('Only JPG, JPEG, PNG, and WebP images are permitted.');
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setFormError('Each photo must be 5 MB or smaller.');
        return;
      }
    }

    setFormError(null);
    setUploadingPhotos(true);
    try {
      const res = await reviewApi.uploadPhotos(files);
      if (res.photos) {
        setForm((prev) => ({
          ...prev,
          photoUrls: [...prev.photoUrls, ...res.photos.map((p) => p.url)].slice(0, 5),
        }));
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload review photo(s).');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBanner(null);

    if (form.comment.trim().length < 10) {
      setFormError('Please write at least 10 characters sharing your honest experience.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingReviewId) {
        await reviewApi.updateReview(editingReviewId, form);
        setBanner({ type: 'success', text: 'Your review has been updated.' });
      } else {
        await reviewApi.createReview(propertyId, form);
        setBanner({ type: 'success', text: 'Thank you! Your review has been published.' });
      }
      setShowForm(false);
      setEditingReviewId(null);
      setForm(DEFAULT_FORM);
      await loadReviews();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!window.confirm('Are you sure you want to permanently delete your review?')) return;
    setBanner(null);
    try {
      await reviewApi.deleteReview(reviewId);
      setBanner({ type: 'success', text: 'Your review has been deleted.' });
      setShowForm(false);
      setEditingReviewId(null);
      await loadReviews();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to delete review.' });
    }
  };

  const handleToggleHelpful = async (reviewId: string) => {
    if (!viewerContext?.isAuthenticated) {
      setBanner({ type: 'error', text: 'Please log in to mark reviews as helpful.' });
      return;
    }
    try {
      const res = await reviewApi.toggleHelpful(reviewId);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, viewerMarkedHelpful: res.markedHelpful, helpfulCount: res.helpfulCount }
            : r
        )
      );
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Could not update helpful vote.' });
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingReviewId) return;
    setReporting(true);
    setBanner(null);
    try {
      await reviewApi.reportReview(reportingReviewId, reportReason, reportDetails || undefined);
      setBanner({ type: 'success', text: 'Review reported to platform moderators for inspection.' });
      setReportingReviewId(null);
      setReportDetails('');
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to report review.' });
    } finally {
      setReporting(false);
    }
  };

  const ratingCriteria: Array<{
    key: 'conditionRating' | 'locationRating' | 'cleanlinessRating' | 'communicationRating' | 'valueRating';
    label: string;
    avg?: number;
  }> = [
    { key: 'conditionRating', label: 'Property Condition', avg: stats?.categoryAverages?.condition },
    { key: 'locationRating', label: 'Location & Surrounding Area', avg: stats?.categoryAverages?.location },
    { key: 'cleanlinessRating', label: 'Cleanliness', avg: stats?.categoryAverages?.cleanliness },
    { key: 'communicationRating', label: 'Owner Communication', avg: stats?.categoryAverages?.communication },
    { key: 'valueRating', label: 'Value for Money', avg: stats?.categoryAverages?.value },
  ];

  return (
    <section className="pt-8 border-t border-gray-200 space-y-6" id="property-reviews">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
            Tenant Reviews & Ratings
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Verified tenant experiences and ratings for {propertyTitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {viewerContext?.canReview && !showForm && (
            <button
              type="button"
              onClick={() => {
                setEditingReviewId(null);
                setForm(DEFAULT_FORM);
                setFormError(null);
                setShowForm(true);
              }}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              Write a Review
            </button>
          )}
          {viewerContext?.hasReviewed && viewerContext.existingReview && !showForm && (
            <button
              type="button"
              onClick={() => handleOpenEdit(viewerContext.existingReview!)}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Your Review
            </button>
          )}
          {!viewerContext?.isAuthenticated && (
            <Link
              to="/login"
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-slate-800 rounded-xl text-xs font-bold transition"
            >
              Sign in to Review
            </Link>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary & Distribution Card */}
      {stats && stats.totalReviews > 0 && (
        <div className="bg-white p-6 rounded-3xl border border-gray-200/90 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 flex flex-col justify-center items-center sm:items-start border-b lg:border-b-0 lg:border-r border-gray-100 pb-5 lg:pb-0 lg:pr-6">
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-black text-slate-900">
                {stats.averageRating.toFixed(1)}
              </span>
              <span className="text-sm font-bold text-slate-400">/ 5.0</span>
            </div>
            <div className="mt-2">
              <StarRating value={stats.averageRating} readOnly size="md" />
            </div>
            <p className="text-xs font-semibold text-slate-600 mt-2">
              Based on {stats.totalReviews} {stats.totalReviews === 1 ? 'review' : 'reviews'}
              {stats.verifiedCount > 0 && (
                <span className="ml-1.5 text-emerald-700">
                  ({stats.verifiedCount} verified)
                </span>
              )}
            </p>
          </div>

          {/* 5..1 Star Bars */}
          <div className="lg:col-span-4 space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = stats.distribution[star] || 0;
              const pct = stats.totalReviews > 0 ? Math.round((count / stats.totalReviews) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-10 font-bold text-slate-700 flex items-center gap-0.5">
                    {star} <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  </span>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-slate-500 font-semibold">{count}</span>
                </div>
              );
            })}
          </div>

          {/* Sub-Category Averages */}
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs">
            {ratingCriteria.map((c) => (
              <div key={c.key} className="flex items-center justify-between bg-slate-50 px-3 py-1.5 rounded-xl">
                <span className="text-slate-600 font-medium">{c.label}</span>
                <span className="font-bold text-slate-900">{c.avg ? c.avg.toFixed(1) : '—'} ★</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submit / Edit Review Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitReview}
          className="bg-white p-6 rounded-3xl border-2 border-blue-100 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                {editingReviewId ? 'Edit Your Property Review' : 'Rate & Review This Property'}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {viewerContext?.isVerifiedTenant
                  ? 'Verified Visitor / Tenant Badge will appear on your review.'
                  : 'Your review will be labeled as an Unverified Review unless you have a confirmed/completed visit.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingReviewId(null);
              }}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold text-slate-800">Overall Rating *</span>
              <StarRating
                value={form.overallRating}
                onChange={(v) => setForm((p) => ({ ...p, overallRating: v }))}
                size="md"
              />
            </div>
            {ratingCriteria.map((c) => (
              <div key={c.key} className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-700">{c.label} *</span>
                <StarRating
                  value={form[c.key]}
                  onChange={(v) => setForm((p) => ({ ...p, [c.key]: v }))}
                  size="sm"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Written Review * (minimum 10 characters)
            </label>
            <textarea
              rows={4}
              value={form.comment}
              onChange={(e) => setForm((p) => ({ ...p, comment: e.target.value }))}
              placeholder="Share details about the neighborhood, water/power reliability, cleanliness, and owner responsiveness..."
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Optional Photos (JPG, PNG, WebP · max 5 MB each · avoid uploading personal documents)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer px-4 py-2 bg-gray-100 hover:bg-gray-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition">
                {uploadingPhotos ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                {uploadingPhotos ? 'Uploading...' : 'Add Photos'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              {form.photoUrls.map((url, idx) => (
                <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-gray-200">
                  <img src={resolveImageUrl(url)} alt="Review upload" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, photoUrls: p.photoUrls.filter((_, i) => i !== idx) }))
                    }
                    className="absolute top-0.5 right-0.5 bg-slate-900/80 text-white rounded-full p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingReviewId(null);
              }}
              className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-slate-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingPhotos}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingReviewId ? 'Save Changes' : 'Publish Review'}
            </button>
          </div>
        </form>
      )}

      {/* Sort & List */}
      <div className="space-y-4">
        {reviews.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Showing {reviews.length} of {stats?.totalReviews || reviews.length} reviews
            </span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as any);
                setPage(1);
              }}
              className="text-xs font-semibold text-slate-700 bg-white px-3 py-2 rounded-xl border border-gray-200 focus:outline-none"
            >
              <option value="recent">Sort: Most Recent</option>
              <option value="highest">Sort: Highest Rating</option>
              <option value="lowest">Sort: Lowest Rating</option>
              <option value="helpful">Sort: Most Helpful</option>
            </select>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : error ? (
          <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-center text-xs text-rose-700">
            {error}
          </div>
        ) : reviews.length === 0 ? (
          <div className="bg-white p-10 rounded-3xl border border-gray-200 text-center space-y-2">
            <Star className="w-8 h-8 text-gray-300 mx-auto" />
            <h4 className="text-base font-bold text-slate-800">No Reviews Yet</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Be the first tenant or visitor to share feedback about {propertyTitle}.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="bg-white p-5 rounded-3xl border border-gray-200/90 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {(review.reviewerName || 'U')[0]}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {review.reviewerName}
                        </span>
                        {review.isVerifiedTenant ? (
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Verified Tenant
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[10px] font-semibold">
                            Unverified Review
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(review.createdAt).toLocaleDateString('en-IN', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <StarRating value={review.overallRating} readOnly size="sm" />
                    <span className="text-xs font-extrabold text-slate-900">
                      {review.overallRating}.0
                    </span>
                  </div>
                </div>

                {/* Sub-ratings pills */}
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2.5 py-1 bg-gray-50 rounded-lg text-slate-600">
                    Condition: <strong>{review.conditionRating}/5</strong>
                  </span>
                  <span className="px-2.5 py-1 bg-gray-50 rounded-lg text-slate-600">
                    Location: <strong>{review.locationRating}/5</strong>
                  </span>
                  <span className="px-2.5 py-1 bg-gray-50 rounded-lg text-slate-600">
                    Cleanliness: <strong>{review.cleanlinessRating}/5</strong>
                  </span>
                  <span className="px-2.5 py-1 bg-gray-50 rounded-lg text-slate-600">
                    Communication: <strong>{review.communicationRating}/5</strong>
                  </span>
                  <span className="px-2.5 py-1 bg-gray-50 rounded-lg text-slate-600">
                    Value: <strong>{review.valueRating}/5</strong>
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {review.comment}
                </p>

                {review.photoUrls && review.photoUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {review.photoUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={resolveImageUrl(url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-20 h-20 rounded-xl overflow-hidden border border-gray-200 block hover:opacity-90"
                      >
                        <img
                          src={resolveImageUrl(url)}
                          alt={`Review attachment ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}

                {/* Owner Reply */}
                {review.reply && (
                  <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-blue-900 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                        Owner Response ({review.reply.ownerName})
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(review.reply.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {review.reply.replyText}
                    </p>
                  </div>
                )}

                {/* Review Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                  <button
                    type="button"
                    onClick={() => handleToggleHelpful(review.id)}
                    className={`px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 transition ${
                      review.viewerMarkedHelpful
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-gray-50 text-slate-600 hover:bg-gray-100'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Helpful ({review.helpfulCount})
                  </button>

                  <div className="flex items-center gap-2">
                    {review.isOwnReview && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(review)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(review.id)}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </>
                    )}
                    {viewerContext?.isAuthenticated && !review.isOwnReview && (
                      <button
                        type="button"
                        onClick={() => setReportingReviewId(review.id)}
                        className="px-3 py-1.5 text-slate-500 hover:text-rose-600 rounded-xl font-semibold flex items-center gap-1"
                      >
                        <Flag className="w-3 h-3" /> Report
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setPage(pg)}
                className={`w-8 h-8 rounded-xl text-xs font-bold transition ${
                  page === pg
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-gray-200 text-slate-700 hover:bg-gray-50'
                }`}
              >
                {pg}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inline Report Modal */}
      {reportingReviewId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="bg-white w-full max-w-md rounded-3xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-base">Report Review</h4>
              <button type="button" onClick={() => setReportingReviewId(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reason *</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
              >
                <option value="Inaccurate or fake review">Inaccurate or fake review</option>
                <option value="Abusive or harassing language">Abusive or harassing language</option>
                <option value="Spam or promotional content">Spam or promotional content</option>
                <option value="Private personal info exposed">Private personal info exposed</option>
                <option value="Wrong property reviewed">Wrong property reviewed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Details (Optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Provide additional context for moderators..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingReviewId(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reporting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
              >
                {reporting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
