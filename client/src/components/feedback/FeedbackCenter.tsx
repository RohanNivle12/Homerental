import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquarePlus,
  CheckCircle2,
  AlertCircle,
  Paperclip,
  X,
  Loader2,
  Clock,
  FileImage,
} from 'lucide-react';
import { feedbackApi } from '../../services/api';
import { FeedbackCategory, UserFeedback } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const FEEDBACK_CATEGORIES: Array<{ value: FeedbackCategory; label: string }> = [
  { value: 'WEBSITE_BUG', label: 'Website issue or bug' },
  { value: 'LISTING_PROBLEM', label: 'Property listing problem' },
  { value: 'LOCATION_INCORRECT', label: 'Incorrect location information' },
  { value: 'SEARCH_FILTER_PROBLEM', label: 'Search and filtering problem' },
  { value: 'MAP_PROBLEM', label: 'Map problem' },
  { value: 'OWNER_EXPERIENCE', label: 'Owner experience' },
  { value: 'TENANT_EXPERIENCE', label: 'Tenant experience' },
  { value: 'FEATURE_REQUEST', label: 'Feature request' },
  { value: 'OTHER', label: 'Other' },
];

export const FeedbackCenter: React.FC = () => {
  const [category, setCategory] = useState<FeedbackCategory>('WEBSITE_BUG');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [contactPreference, setContactPreference] = useState('EMAIL');
  const [attachments, setAttachments] = useState<
    Array<{ url: string; publicId?: string; mimeType: string; originalName: string; previewUrl: string }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [myFeedbacks, setMyFeedbacks] = useState<UserFeedback[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadMyFeedback = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await feedbackApi.getMyFeedback({ page, limit: 10 });
      setMyFeedbacks(res.feedbacks || []);
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (err) {
      console.error('Failed to load feedback history:', err);
    } finally {
      setLoadingList(false);
    }
  }, [page]);

  useEffect(() => {
    loadMyFeedback();
  }, [loadMyFeedback]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    if (attachments.length + files.length > 3) {
      setError('Maximum 3 screenshots or attachments allowed.');
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    for (const f of files) {
      if (!allowed.includes(f.type)) {
        setError('Only JPG, JPEG, PNG, or WebP screenshots are accepted.');
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setError('Each attachment must be 5 MB or smaller.');
        return;
      }
    }

    setError(null);
    setUploading(true);
    try {
      const res = await feedbackApi.uploadAttachments(files);
      const uploaded = (res.attachments || []).map((a, idx) => ({
        ...a,
        previewUrl: URL.createObjectURL(files[idx] || files[0]),
      }));
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 3));
    } catch (err: any) {
      setError(err?.message || 'Failed to upload screenshot.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (subject.trim().length < 3) {
      setError('Please enter a brief subject (at least 3 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please describe your issue or suggestion (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await feedbackApi.createFeedback({
        category,
        subject: subject.trim(),
        description: description.trim(),
        contactPreference: contactPreference || undefined,
        attachments: attachments.map(({ url, publicId, mimeType, originalName }) => ({
          url,
          publicId,
          mimeType,
          originalName,
        })),
      });
      setSuccessMsg(`Feedback saved cleanly (Reference ID: ${res.feedback.id.slice(0, 8)}).`);
      setSubject('');
      setDescription('');
      setAttachments([]);
      await loadMyFeedback();
    } catch (err: any) {
      setError(err?.message || 'Failed to save feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewPrivateAttachment = async (feedbackId: string, attachmentId: string) => {
    try {
      const blobUrl = await feedbackApi.fetchAttachmentBlobUrl(feedbackId, attachmentId);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      alert(err?.message || 'Could not open attachment.');
    }
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'RESOLVED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'REJECTED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'IN_PROGRESS':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'UNDER_REVIEW':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-8">
      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-200 shadow-xs space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <MessageSquarePlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Submit Application Feedback</h2>
            <p className="text-xs text-slate-500">
              Report bugs, incorrect locations, map issues, or request new features directly to the HomeFinder team.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {FEEDBACK_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Preferred Contact Method (Optional)
            </label>
            <select
              value={contactPreference}
              onChange={(e) => setContactPreference(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="EMAIL">Account Email</option>
              <option value="PHONE">Phone Number (if provided)</option>
              <option value="IN_APP">In-App Notifications Only</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
            Subject *
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary of the issue or suggestion..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
            Description *
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Steps to reproduce, location name details, or your suggestion..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase text-slate-600">
            Optional Screenshot / Attachment (JPG, PNG, WebP · max 5 MB)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer px-4 py-2 bg-gray-100 hover:bg-gray-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
              {uploading ? 'Uploading...' : 'Attach Screenshot'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 bg-slate-50 border border-gray-200 px-3 py-1.5 rounded-xl text-xs"
              >
                <FileImage className="w-3.5 h-3.5 text-blue-600" />
                <span className="max-w-[140px] truncate">{att.originalName}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm disabled:opacity-50 flex items-center gap-2"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Submit Feedback
          </button>
        </div>
      </form>

      {/* Submitted History */}
      <div className="space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">Your Submitted Feedback</h3>

        {loadingList ? (
          <div className="py-10 flex justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : myFeedbacks.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl border border-gray-200 text-center text-xs text-slate-500">
            You have not submitted any application feedback yet.
          </div>
        ) : (
          <div className="space-y-3">
            {myFeedbacks.map((fb) => (
              <div
                key={fb.id}
                className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-400">#{fb.id.slice(0, 8)}</span>
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md text-[10px] font-bold">
                        {FEEDBACK_CATEGORIES.find((c) => c.value === fb.category)?.label || fb.category}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm mt-1">{fb.subject}</h4>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusStyle(
                      fb.status
                    )}`}
                  >
                    {fb.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                  {fb.description}
                </p>

                {fb.attachments && fb.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fb.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => handleViewPrivateAttachment(fb.id, att.id)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                      >
                        <FileImage className="w-3 h-3 text-blue-600" />
                        {att.originalName || 'View Screenshot'}
                      </button>
                    ))}
                  </div>
                )}

                {fb.adminReply && (
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                    <div className="font-bold text-emerald-800">HomeFinder Team Response</div>
                    <p>{fb.adminReply}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Submitted{' '}
                    {new Date(fb.createdAt).toLocaleDateString('en-IN')}
                  </span>
                  {fb.resolvedAt && (
                    <span>Resolved {new Date(fb.resolvedAt).toLocaleDateString('en-IN')}</span>
                  )}
                </div>
              </div>
            ))}

            {totalPages > 1 && (
              <div className="flex justify-center gap-2 pt-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setPage(pg)}
                    className={`w-8 h-8 rounded-xl text-xs font-bold ${
                      page === pg ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-slate-700'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
