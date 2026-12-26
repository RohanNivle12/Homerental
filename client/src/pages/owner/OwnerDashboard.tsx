import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Building,
  Calendar,
  MessageSquare,
  ShieldCheck,
  PlusCircle,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  Edit,
  UploadCloud,
  Check,
  Play,
  Pause,
  Home,
  AlertTriangle,
  FileText,
  Shield,
  X,
  Star,
  Flag,
} from 'lucide-react';
import { propertyApi, visitApi, inquiryApi, commonApi, reviewApi, resolveImageUrl, FALLBACK_PROPERTY_IMAGE } from '../../services/api';
import { Property, VisitRequest, Inquiry, PropertyReview } from '../../types';
import { StarRating } from '../../components/reviews/StarRating';
import { BrandLogo } from '../../components/common/BrandLogo';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { useAuth } from '../../context/AuthContext';

export const OwnerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'properties';

  const [properties, setProperties] = useState<Property[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);

  // Inquiries reply modal state
  const [replyingInquiryId, setReplyingInquiryId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Verification submission state
  const [docType, setDocType] = useState('GOVT_ID');
  const [docUrl, setDocUrl] = useState('');
  const [verifMsg, setVerifMsg] = useState<string | null>(null);

  // Property Activation / Rented state management
  const [rentConfirmationProperty, setRentConfirmationProperty] = useState<Property | null>(null);
  const [viewingEnergyBillUrl, setViewingEnergyBillUrl] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Owner Review Management state
  const [ownerReviews, setOwnerReviews] = useState<PropertyReview[]>([]);
  const [reviewSummaries, setReviewSummaries] = useState<
    Array<{ propertyId: string; title: string; locality: string; city: string; totalReviews: number; averageRating: number }>
  >([]);
  const [reviewFilterPropertyId, setReviewFilterPropertyId] = useState<string>('');
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [reviewReplyDraft, setReviewReplyDraft] = useState('');
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [reviewReportReason, setReviewReportReason] = useState('Inaccurate or fake review');
  const [reviewReportDetails, setReviewReportDetails] = useState('');
  const [reviewBanner, setReviewBanner] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const setTab = (tabName: string) => {
    setSearchParams({ tab: tabName });
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pData, vData, iData, rData] = await Promise.all([
        propertyApi.getOwnerProperties(),
        visitApi.getOwnerVisits(),
        inquiryApi.getOwnerInquiries(),
        reviewApi.getOwnerReviews({ propertyId: reviewFilterPropertyId || undefined, limit: 50 }),
      ]);
      setProperties(pData.properties || []);
      setVisits(vData.visits || []);
      setInquiries(iData.inquiries || []);
      setOwnerReviews(rData.reviews || []);
      setReviewSummaries(rData.propertySummaries || []);
    } catch (err: any) {
      console.error('Failed to load owner data:', err);
      setLoadError(err?.message || 'Unable to load owner dashboard data from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [reviewFilterPropertyId]);

  const handleStatusChange = async (propertyId: string, newStatus: 'AVAILABLE' | 'RENTED' | 'PAUSED') => {
    setActionLoadingId(propertyId);
    try {
      await propertyApi.updatePropertyStatus(propertyId, newStatus);
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, status: newStatus } : p))
      );
    } catch (err: any) {
      alert(err.message || 'Failed to update property status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteProperty = async (propertyId: string) => {
    if (!window.confirm('Are you sure you want to delete this property listing permanently?')) return;
    try {
      await propertyApi.deleteProperty(propertyId);
      setProperties((prev) => prev.filter((p) => p.id !== propertyId));
    } catch (err: any) {
      alert(err.message || 'Failed to delete property.');
    }
  };

  const handleUpdateVisitStatus = async (
    id: string,
    status: 'ACCEPTED' | 'REJECTED',
    notes?: string
  ) => {
    try {
      await visitApi.updateVisitStatus(id, status, notes);
      setVisits((prev) =>
        prev.map((v) => (v.id === id ? { ...v, status, ownerNotes: notes } : v))
      );
    } catch (err: any) {
      alert(err.message || 'Failed to update visit request.');
    }
  };

  const handleSendReply = async (inquiryId: string) => {
    if (!replyText.trim()) return;
    try {
      await inquiryApi.replyInquiry(inquiryId, replyText);
      setInquiries((prev) =>
        prev.map((inq) =>
          inq.id === inquiryId ? { ...inq, ownerReply: replyText, status: 'RESPONDED' } : inq
        )
      );
      setReplyingInquiryId(null);
      setReplyText('');
    } catch (err: any) {
      alert(err.message || 'Failed to reply to inquiry.');
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifMsg(null);
    try {
      await commonApi.submitOwnerVerification(docType, docUrl || 'https://placehold.co/600x400?text=Verified+Deed');
      setVerifMsg('Verification document submitted! Admin will review your profile.');
    } catch (err: any) {
      setVerifMsg(err.message || 'Failed to submit document.');
    }
  };

  // Aggregated metrics
  const totalViews = properties.reduce((acc, p) => acc + (p.viewsCount || 0), 0);
  const pendingVisits = visits.filter((v) => v.status === 'PENDING').length;
  const pendingModeration = properties.filter((p) => p.moderationStatus === 'PENDING').length;

  return (
    <div className="bg-gray-50 min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Welcome Header */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white font-extrabold text-xl flex items-center justify-center shadow-md shadow-emerald-500/20">
              {user?.fullName?.[0] || 'L'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{user?.fullName}</h1>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-md">
                  Property Landlord
                </span>
                {user?.ownerVerification?.status === 'APPROVED' && (
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-md flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            <BrandLogo size="xs" surface="light" className="hidden md:inline-flex" />
            <Link
              to="/dashboard/owner/create-listing"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/20 flex items-center gap-2 shrink-0"
            >
              <PlusCircle className="w-4 h-4" /> Add New Property Listing
            </Link>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            onClick={() => setTab('properties')}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-blue-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Total Listings
              </span>
              <Building className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{properties.length}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {pendingModeration > 0 && `${pendingModeration} pending admin review`}
            </div>
          </div>

          <div
            onClick={() => setTab('visits')}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-emerald-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Visit Requests
              </span>
              <Calendar className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{visits.length}</div>
            <div className="text-[11px] text-amber-600 font-semibold mt-0.5">
              {pendingVisits > 0 ? `${pendingVisits} requests awaiting reply` : 'All caught up'}
            </div>
          </div>

          <div
            onClick={() => setTab('inquiries')}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-purple-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Tenant Inquiries
              </span>
              <MessageSquare className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{inquiries.length}</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Total Views
              </span>
              <Eye className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{totalViews}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Across all active homes</div>
          </div>
        </div>

        {/* Tab Header */}
        <div className="flex border-b border-gray-200 gap-4 text-sm font-semibold">
          <button
            onClick={() => setTab('properties')}
            className={`pb-3 px-2 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'properties'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building className="w-4 h-4" />
            My Properties ({properties.length})
          </button>

          <button
            onClick={() => setTab('visits')}
            className={`pb-3 px-2 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'visits'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            Visit Appointments ({visits.length})
          </button>

          <button
            onClick={() => setTab('inquiries')}
            className={`pb-3 px-2 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'inquiries'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Inquiries ({inquiries.length})
          </button>

          <button
            onClick={() => setTab('reviews')}
            className={`pb-3 px-2 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'reviews'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Star className="w-4 h-4" />
            Reviews ({ownerReviews.length})
          </button>

          <button
            onClick={() => setTab('verification')}
            className={`pb-3 px-2 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'verification'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Owner Verification
          </button>
        </div>

        {/* Tab Content */}
        {loadError && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-xs text-rose-800">
            <span className="font-semibold">{loadError}</span>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 bg-rose-600 text-white rounded-xl font-bold"
            >
              Retry
            </button>
          </div>
        )}
        {loading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" />
          </div>
        ) : (
          <div>
            {/* 1. Properties Tab */}
            {activeTab === 'properties' && (
              <div className="space-y-4">
                {properties.length === 0 ? (
                  <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-3">
                    <Building className="w-10 h-10 text-gray-300 mx-auto" />
                    <h3 className="text-base font-bold text-slate-800">You Have No Properties Listed</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      List your rental home in 2 minutes with zero brokerage and receive verified visit requests.
                    </p>
                    <Link
                      to="/dashboard/owner/create-listing"
                      className="inline-block px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold"
                    >
                      Create First Listing
                    </Link>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50/80 border-b border-gray-200 text-slate-500 uppercase tracking-wider font-semibold">
                          <tr>
                            <th className="p-4">Property</th>
                            <th className="p-4">Monthly Rent</th>
                            <th className="p-4">Status</th>
                            <th className="p-4">Availability Controls</th>
                            <th className="p-4">Moderation</th>
                            <th className="p-4">Views</th>
                            <th className="p-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {properties.map((prop) => (
                            <tr key={prop.id} className="hover:bg-slate-50/50">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={resolveImageUrl(prop.images?.[0]?.url)}
                                    onError={(e) => {
                                      const img = e.currentTarget;
                                      if (img.src !== FALLBACK_PROPERTY_IMAGE) {
                                        img.src = FALLBACK_PROPERTY_IMAGE;
                                      }
                                    }}
                                    alt=""
                                    className="w-12 h-10 rounded-lg object-cover shrink-0 bg-gray-100"
                                  />
                                  <div>
                                    <Link
                                      to={`/properties/${prop.id}`}
                                      className="font-bold text-slate-900 hover:text-blue-600 line-clamp-1"
                                    >
                                      {prop.title}
                                    </Link>
                                    <div className="text-[11px] text-slate-500">
                                      {prop.bedrooms} BHK • {prop.locality}, {prop.city}
                                    </div>
                                    {prop.energyBillUrl && (
                                      <button
                                        type="button"
                                        onClick={() => setViewingEnergyBillUrl(prop.energyBillUrl!)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 mt-1 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold rounded border border-amber-200 transition"
                                        title="View private energy bill verification document"
                                      >
                                        <Shield className="w-3 h-3 text-amber-600" /> Private Energy Bill Attached
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="p-4 font-bold text-slate-800">
                                ₹{Number(prop.monthlyRent).toLocaleString('en-IN')}/mo
                              </td>

                              {/* Status Badge */}
                              <td className="p-4">
                                {prop.status === 'AVAILABLE' ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-lg border border-emerald-200 text-xs">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Active (Available)
                                  </span>
                                ) : prop.status === 'PAUSED' ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 font-bold rounded-lg border border-amber-200 text-xs">
                                    <Pause className="w-3 h-3" />
                                    Inactive (Paused)
                                  </span>
                                ) : prop.status === 'RENTED' ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 text-purple-700 font-bold rounded-lg border border-purple-200 text-xs">
                                    <Home className="w-3 h-3" />
                                    Rented Out
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 font-bold rounded-lg border border-gray-200 text-xs">
                                    Draft
                                  </span>
                                )}
                              </td>

                              {/* Owner Quick Controls */}
                              <td className="p-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {prop.status === 'AVAILABLE' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === prop.id}
                                        onClick={() => handleStatusChange(prop.id, 'PAUSED')}
                                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold rounded-lg text-[11px] border border-amber-200 transition"
                                        title="Temporarily deactivate listing from public search"
                                      >
                                        Deactivate
                                      </button>
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === prop.id}
                                        onClick={() => setRentConfirmationProperty(prop)}
                                        className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold rounded-lg text-[11px] border border-purple-200 transition"
                                        title="Mark as rented"
                                      >
                                        Mark Rented
                                      </button>
                                    </>
                                  )}

                                  {prop.status === 'PAUSED' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === prop.id}
                                        onClick={() => handleStatusChange(prop.id, 'AVAILABLE')}
                                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded-lg text-[11px] border border-emerald-200 flex items-center gap-1 transition"
                                        title="Make listing active and visible again"
                                      >
                                        <Play className="w-3 h-3" /> Activate
                                      </button>
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === prop.id}
                                        onClick={() => setRentConfirmationProperty(prop)}
                                        className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold rounded-lg text-[11px] border border-purple-200 transition"
                                      >
                                        Mark Rented
                                      </button>
                                    </>
                                  )}

                                  {prop.status === 'RENTED' && (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === prop.id}
                                      onClick={() => handleStatusChange(prop.id, 'AVAILABLE')}
                                      className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-[11px] border border-blue-200 flex items-center gap-1 transition"
                                      title="Reactivate and re-list property as available for rent"
                                    >
                                      <Play className="w-3 h-3" /> Reactivate / Re-list
                                    </button>
                                  )}

                                  {prop.status === 'DRAFT' && (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === prop.id}
                                      onClick={() => handleStatusChange(prop.id, 'AVAILABLE')}
                                      className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded-lg text-[11px] border border-emerald-200 flex items-center gap-1 transition"
                                    >
                                      <Play className="w-3 h-3" /> Publish
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="p-4">
                                {prop.moderationStatus === 'APPROVED' ? (
                                  <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-md text-[10px]">
                                    Approved
                                  </span>
                                ) : prop.moderationStatus === 'REJECTED' ? (
                                  <span
                                    title={prop.rejectionReason || ''}
                                    className="px-2 py-0.5 bg-rose-50 text-rose-700 font-bold rounded-md text-[10px]"
                                  >
                                    Rejected
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-bold rounded-md text-[10px]">
                                    Under Review
                                  </span>
                                )}
                              </td>

                              <td className="p-4 text-slate-600 font-semibold">{prop.viewsCount || 0}</td>

                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <Link
                                    to={`/dashboard/owner/edit-listing/${prop.id}`}
                                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg"
                                    title={prop.status === 'DRAFT' ? 'Continue Editing Draft' : 'Edit Listing'}
                                  >
                                    <Edit className="w-4 h-4" />
                                  </Link>
                                  <Link
                                    to={`/properties/${prop.id}`}
                                    className="p-1.5 hover:bg-gray-100 rounded-lg text-slate-600"
                                    title="View Property"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </Link>
                                  <button
                                    onClick={() => handleDeleteProperty(prop.id)}
                                    className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg"
                                    title="Delete Listing"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. Visit Requests Tab */}
            {activeTab === 'visits' && (
              <div className="space-y-4">
                {visits.length === 0 ? (
                  <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-3">
                    <Calendar className="w-10 h-10 text-gray-300 mx-auto" />
                    <h3 className="text-base font-bold text-slate-800">No Visit Appointments Yet</h3>
                    <p className="text-xs text-slate-500">
                      When prospective tenants request property inspections, they will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visits.map((v) => (
                      <div
                        key={v.id}
                        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-bold text-sm text-slate-900">
                              {v.tenant?.fullName || 'Prospective Tenant'}
                            </span>
                            <div className="text-xs text-slate-500">{v.tenant?.email}</div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              v.status === 'ACCEPTED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : v.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {v.status}
                          </span>
                        </div>

                        <div className="p-3 bg-gray-50 rounded-xl text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Property:</span>
                            <span className="font-bold text-slate-800 line-clamp-1">
                              {v.property?.title}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Date & Time:</span>
                            <span className="font-bold text-slate-800">
                              {new Date(v.visitDate).toLocaleDateString()} ({v.timeSlot})
                            </span>
                          </div>
                          {v.notes && (
                            <div className="pt-1 text-slate-600 italic">"{v.notes}"</div>
                          )}
                        </div>

                        {v.status === 'PENDING' && (
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => {
                                const note = prompt('Optional rejection reason for tenant:');
                                handleUpdateVisitStatus(v.id, 'REJECTED', note || undefined);
                              }}
                              className="px-3 py-1.5 border border-rose-200 text-rose-600 rounded-xl text-xs font-semibold hover:bg-rose-50"
                            >
                              Decline
                            </button>
                            <button
                              onClick={() => {
                                const note = prompt('Optional confirmation note or gate instructions:');
                                handleUpdateVisitStatus(v.id, 'ACCEPTED', note || undefined);
                              }}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs"
                            >
                              Accept Appointment
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. Inquiries Tab */}
            {activeTab === 'inquiries' && (
              <div className="space-y-4">
                {inquiries.length === 0 ? (
                  <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-3">
                    <MessageSquare className="w-10 h-10 text-gray-300 mx-auto" />
                    <h3 className="text-base font-bold text-slate-800">No Tenant Inquiries</h3>
                    <p className="text-xs text-slate-500">
                      Messages sent by prospective tenants will show up here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {inquiries.map((inq) => (
                      <div
                        key={inq.id}
                        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-bold text-sm text-slate-900">
                            {inq.tenant?.fullName} •{' '}
                            <span className="text-xs font-normal text-slate-500">
                              {inq.property?.title}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              inq.status === 'RESPONDED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {inq.status}
                          </span>
                        </div>

                        <div className="p-3 bg-gray-50 rounded-xl text-xs">
                          <p className="text-slate-800">"{inq.message}"</p>
                        </div>

                        {inq.ownerReply ? (
                          <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs space-y-1">
                            <span className="text-blue-800 font-bold text-[10px]">Your Response:</span>
                            <p className="text-slate-900">{inq.ownerReply}</p>
                          </div>
                        ) : (
                          <div>
                            {replyingInquiryId === inq.id ? (
                              <div className="space-y-2 pt-2">
                                <textarea
                                  rows={2}
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder="Type your answer to the tenant..."
                                  className="w-full p-2.5 border border-gray-200 rounded-xl text-xs"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => setReplyingInquiryId(null)}
                                    className="px-3 py-1 text-xs text-slate-600"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => handleSendReply(inq.id)}
                                    className="px-4 py-1 bg-blue-600 text-white rounded-xl text-xs font-bold"
                                  >
                                    Send Reply
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => {
                                  setReplyingInquiryId(inq.id);
                                  setReplyText('');
                                }}
                                className="text-xs font-semibold text-blue-600 hover:underline"
                              >
                                Reply to Tenant
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. Owner Verification Tab */}
            {activeTab === 'verification' && (
              <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-200 shadow-xs max-w-xl space-y-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    Verified Landlord Status
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Verified landlords get 4x more tenant visits, priority search rankings, and instant auto-approval for new listings.
                  </p>
                </div>

                {user?.ownerVerification?.status === 'APPROVED' ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800">
                    <CheckCircle className="w-6 h-6 text-emerald-600 shrink-0" />
                    <div>
                      <div className="font-bold text-sm">You Are a Verified Landlord!</div>
                      <div className="text-xs">
                        Your identity documents were approved. All your listings display the verified badge.
                      </div>
                    </div>
                  </div>
                ) : user?.ownerVerification?.status === 'PENDING' ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-amber-800">
                    <Clock className="w-6 h-6 text-amber-600 shrink-0" />
                    <div>
                      <div className="font-bold text-sm">Verification Under Review</div>
                      <div className="text-xs">
                        Our administrators are currently reviewing your submitted document.
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitVerification} className="space-y-4">
                    {verifMsg && (
                      <div className="p-3 bg-blue-50 text-blue-800 text-xs rounded-xl">{verifMsg}</div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Select Document Type
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      >
                        <option value="GOVT_ID">Government ID Proof (Aadhaar / Passport)</option>
                        <option value="PROPERTY_DEED">Sale Deed / Allotment Letter</option>
                        <option value="UTILITY_BILL">Electricity / Water Utility Bill</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Document Image or PDF URL
                      </label>
                      <input
                        type="url"
                        value={docUrl}
                        onChange={(e) => setDocUrl(e.target.value)}
                        placeholder="https://example.com/document.pdf or upload URL"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                    >
                      <UploadCloud className="w-4 h-4" />
                      Submit Verification Proof
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* 5. Owner Review Management Tab */}
            {activeTab === 'reviews' && (
              <div className="space-y-6">
                {reviewBanner && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-semibold flex justify-between items-center">
                    <span>{reviewBanner}</span>
                    <button type="button" onClick={() => setReviewBanner(null)}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Per-property Rating Summary */}
                {reviewSummaries.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {reviewSummaries.map((sum) => (
                      <button
                        key={sum.propertyId}
                        type="button"
                        onClick={() =>
                          setReviewFilterPropertyId((prev) =>
                            prev === sum.propertyId ? '' : sum.propertyId
                          )
                        }
                        className={`text-left bg-white p-4 rounded-2xl border transition ${
                          reviewFilterPropertyId === sum.propertyId
                            ? 'border-blue-500 ring-2 ring-blue-500/20'
                            : 'border-gray-200 hover:border-blue-200'
                        }`}
                      >
                        <div className="font-bold text-slate-900 text-sm truncate">{sum.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {sum.locality}, {sum.city}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between">
                          <span className="flex items-center gap-1 text-sm font-black text-slate-900">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                            {sum.totalReviews > 0 ? sum.averageRating.toFixed(1) : '—'}
                          </span>
                          <span className="text-xs text-slate-500 font-semibold">
                            {sum.totalReviews} {sum.totalReviews === 1 ? 'review' : 'reviews'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-bold text-slate-900 text-sm">
                    Tenant Reviews {reviewFilterPropertyId ? '(Filtered)' : ''}
                  </h3>
                  <select
                    value={reviewFilterPropertyId}
                    onChange={(e) => setReviewFilterPropertyId(e.target.value)}
                    className="text-xs font-semibold bg-white border border-gray-200 rounded-xl px-3 py-2"
                  >
                    <option value="">All My Properties</option>
                    {reviewSummaries.map((s) => (
                      <option key={s.propertyId} value={s.propertyId}>
                        {s.title} ({s.totalReviews})
                      </option>
                    ))}
                  </select>
                </div>

                {ownerReviews.length === 0 ? (
                  <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center space-y-2">
                    <Star className="w-10 h-10 text-gray-300 mx-auto" />
                    <h4 className="text-base font-bold text-slate-800">No Tenant Reviews Yet</h4>
                    <p className="text-xs text-slate-500">
                      Reviews left by tenants who visited or inquired on your properties will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {ownerReviews.map((r) => (
                      <div
                        key={r.id}
                        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link
                              to={`/properties/${r.propertyId}`}
                              className="font-bold text-slate-900 hover:text-blue-600 text-sm"
                            >
                              {r.property?.title || 'Rental Property'}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                              <span>By <strong>{r.reviewerName}</strong></span>
                              {r.isVerifiedTenant && (
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-bold">
                                  Verified Tenant
                                </span>
                              )}
                              <span>• {new Date(r.createdAt).toLocaleDateString('en-IN')}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StarRating value={r.overallRating} readOnly size="sm" />
                            <span className="font-bold text-xs text-slate-900">{r.overallRating}/5</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {r.comment}
                        </p>

                        {r.reply && replyingReviewId !== r.id && (
                          <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs space-y-1">
                            <div className="font-bold text-blue-900">Your Reply</div>
                            <p className="text-slate-700">{r.reply.replyText}</p>
                          </div>
                        )}

                        {replyingReviewId === r.id ? (
                          <div className="space-y-2 bg-slate-50 p-3.5 rounded-xl">
                            <textarea
                              rows={3}
                              value={reviewReplyDraft}
                              onChange={(e) => setReviewReplyDraft(e.target.value)}
                              placeholder="Write a helpful, professional response to this tenant..."
                              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(null);
                                  setReviewReplyDraft('');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-600"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await reviewApi.replyToReview(r.id, reviewReplyDraft);
                                    setReplyingReviewId(null);
                                    setReviewReplyDraft('');
                                    setReviewBanner('Your reply was published and the tenant has been notified.');
                                    await loadData();
                                  } catch (err: any) {
                                    alert(err?.message || 'Failed to publish reply.');
                                  }
                                }}
                                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
                              >
                                Post Reply
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingReviewId(r.id);
                                setReviewReplyDraft(r.reply?.replyText || '');
                              }}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-bold"
                            >
                              {r.reply ? 'Edit Your Reply' : 'Reply to Review'}
                            </button>

                            {r.alreadyReportedByOwner ? (
                              <span className="text-[11px] font-semibold text-amber-700">
                                Reported to Moderation
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReportingReviewId(r.id)}
                                className="px-3 py-1.5 text-slate-500 hover:text-rose-600 font-semibold flex items-center gap-1"
                              >
                                <Flag className="w-3.5 h-3.5" /> Report Abuse / Fake
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {reportingReviewId && (
                  <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-md rounded-3xl p-6 space-y-4 shadow-xl">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900 text-base">Report Review for Moderation</h4>
                        <button type="button" onClick={() => setReportingReviewId(null)}>
                          <X className="w-5 h-5 text-slate-400" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">
                        Owners cannot delete negative reviews directly. Reporting flags the review for platform moderator review.
                      </p>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Reason *</label>
                        <select
                          value={reviewReportReason}
                          onChange={(e) => setReviewReportReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                        >
                          <option value="Inaccurate or fake review">Inaccurate or fake review</option>
                          <option value="Abusive or defamatory content">Abusive or defamatory content</option>
                          <option value="Spam or competitor sabotage">Spam or competitor sabotage</option>
                          <option value="User never visited or contacted">User never visited or contacted</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Additional Details</label>
                        <textarea
                          rows={3}
                          value={reviewReportDetails}
                          onChange={(e) => setReviewReportDetails(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                          placeholder="Explain why this review violates HomeFinder guidelines..."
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
                          type="button"
                          onClick={async () => {
                            try {
                              await reviewApi.reportReview(
                                reportingReviewId,
                                reviewReportReason,
                                reviewReportDetails || undefined
                              );
                              setReportingReviewId(null);
                              setReviewReportDetails('');
                              setReviewBanner('Review reported to platform administrators.');
                              await loadData();
                            } catch (err: any) {
                              alert(err?.message || 'Failed to report review.');
                            }
                          }}
                          className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
                        >
                          Submit Report
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {/* Confirmation Modal for Marking Property as Rented */}
        {rentConfirmationProperty && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-5 animate-in fade-in zoom-in-95 duration-150">
              <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Home className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">Mark Property as Rented?</h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  You are marking <strong className="text-slate-800">"{rentConfirmationProperty.title}"</strong> as rented.
                </p>
                <div className="mt-3 p-3 bg-purple-50 rounded-xl border border-purple-100 text-[11px] text-purple-800 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-purple-600 shrink-0" /> Important Effects:
                  </div>
                  <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                    <li>Hidden immediately from Explore Rentals & Maps</li>
                    <li>Excluded from all tenant search results</li>
                    <li>You can reactivate and re-list it anytime from this dashboard</li>
                  </ul>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRentConfirmationProperty(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-gray-300 text-slate-700 text-xs font-bold hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleStatusChange(rentConfirmationProperty.id, 'RENTED');
                    setRentConfirmationProperty(null);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition"
                >
                  Confirm: Mark Rented
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Private Energy Bill Viewer Modal */}
        {viewingEnergyBillUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-gray-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Private Energy Bill Verification</h3>
                    <p className="text-[11px] text-slate-500">Confidential document — visible only to you and administrators</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingEnergyBillUrl(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-gray-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden border border-gray-200 bg-slate-50 flex items-center justify-center max-h-[60vh]">
                <img
                  src={viewingEnergyBillUrl}
                  alt="Private Energy Bill"
                  className="w-full h-auto max-h-[60vh] object-contain"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setViewingEnergyBillUrl(null)}
                  className="py-2 px-5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition"
                >
                  Close Document
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
