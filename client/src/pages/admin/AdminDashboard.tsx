import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ShieldAlert,
  Users,
  Building,
  CheckCircle2,
  XCircle,
  Flag,
  FileText,
  Search,
  Check,
  X,
  Eye,
  ShieldCheck,
  AlertTriangle,
  History,
  Play,
  Pause,
  MapPin,
  Star,
  MessageSquarePlus,
  FileImage,
} from 'lucide-react';
import { adminApi, feedbackApi } from '../../services/api';
import { UnverifiedLocationEntry, UserFeedback, FeedbackStatus } from '../../types';
import { FEEDBACK_CATEGORIES } from '../../components/feedback/FeedbackCenter';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { BrandLogo } from '../../components/common/BrandLogo';

export const AdminDashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';

  const [overview, setOverview] = useState<any>(null);
  const [properties, setProperties] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [unverifiedLocations, setUnverifiedLocations] = useState<UnverifiedLocationEntry[]>([]);
  const [locationStatusFilter, setLocationStatusFilter] = useState<
    'UNVERIFIED' | 'ALL' | 'APPROVED' | 'MATCHED' | 'REJECTED'
  >('UNVERIFIED');
  const [correctedInputs, setCorrectedInputs] = useState<Record<string, string>>({});
  const [matchSelections, setMatchSelections] = useState<Record<string, string>>({});
  const [locationNotes, setLocationNotes] = useState<Record<string, string>>({});
  const [locActionLoadingId, setLocActionLoadingId] = useState<string | null>(null);
  const [locBanner, setLocBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin Review Moderation State
  const [adminReviews, setAdminReviews] = useState<any[]>([]);
  const [reviewModFilter, setReviewModFilter] = useState<string>('ALL');
  const [reviewModBanner, setReviewModBanner] = useState<string | null>(null);

  // Admin Feedback Management State
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>([]);
  const [fbCategoryFilter, setFbCategoryFilter] = useState('ALL');
  const [fbStatusFilter, setFbStatusFilter] = useState('ALL');
  const [fbSearch, setFbSearch] = useState('');
  const [fbStartDate, setFbStartDate] = useState('');
  const [fbEndDate, setFbEndDate] = useState('');
  const [selectedFeedback, setSelectedFeedback] = useState<UserFeedback | null>(null);
  const [fbNextStatus, setFbNextStatus] = useState<FeedbackStatus>('UNDER_REVIEW');
  const [fbReplyDraft, setFbReplyDraft] = useState('');
  const [fbInternalNoteDraft, setFbInternalNoteDraft] = useState('');
  const [fbSaving, setFbSaving] = useState(false);
  const [fbBanner, setFbBanner] = useState<string | null>(null);

  // Admin All-India Location Directory Management State
  const [locSubTab, setLocSubTab] = useState<'queue' | 'directory'>('queue');
  const [dirStates, setDirStates] = useState<any[]>([]);
  const [dirDistricts, setDirDistricts] = useState<any[]>([]);
  const [dirSubdistricts, setDirSubdistricts] = useState<any[]>([]);
  const [dirVillages, setDirVillages] = useState<any[]>([]);
  const [dirStateId, setDirStateId] = useState('');
  const [dirDistrictId, setDirDistrictId] = useState('');
  const [dirSubdistrictId, setDirSubdistrictId] = useState('');
  const [newLocLevel, setNewLocLevel] = useState<'STATE' | 'DISTRICT' | 'TALUKA' | 'VILLAGE'>('DISTRICT');
  const [newLocName, setNewLocName] = useState('');
  const [newLocCode, setNewLocCode] = useState('');
  const [newLocIsUrban, setNewLocIsUrban] = useState(false);
  const [dirSaving, setDirSaving] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // User search
  const [userSearch, setUserSearch] = useState('');
  const [propertyActionLoadingId, setPropertyActionLoadingId] = useState<string | null>(null);
  const [emailDiagnostics, setEmailDiagnostics] = useState<{ smtp: any; storage: any; recentEmailLogs: any[] } | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const setTab = (tab: string) => {
    setSearchParams({ tab });
  };

  const loadDirectory = async (
    sId = dirStateId,
    dId = dirDistrictId,
    subId = dirSubdistrictId
  ) => {
    try {
      const dir = await adminApi.getLocationDirectory({
        stateId: sId || undefined,
        districtId: dId || undefined,
        subdistrictId: subId || undefined,
      });
      setDirStates(dir.states || []);
      setDirDistricts(dir.districts || []);
      setDirSubdistricts(dir.subdistricts || []);
      setDirVillages(dir.villages || []);
    } catch (err) {
      console.error('Failed to load location directory:', err);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [oData, pData, uData, rData, vData, aData, lData, revData, fbData, emailDiag] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getProperties({ limit: 50 }),
        adminApi.getUsers({ limit: 50, search: userSearch || undefined }),
        adminApi.getReports(),
        adminApi.getOwnerVerifications(),
        adminApi.getAuditLogs({ limit: 50 }),
        adminApi.getUnverifiedLocations({ status: locationStatusFilter, limit: 50 }),
        adminApi.getReviews({ status: reviewModFilter, limit: 50 }),
        adminApi.getFeedback({
          category: fbCategoryFilter !== 'ALL' ? fbCategoryFilter : undefined,
          status: fbStatusFilter !== 'ALL' ? fbStatusFilter : undefined,
          search: fbSearch.trim() || undefined,
          startDate: fbStartDate || undefined,
          endDate: fbEndDate || undefined,
          limit: 50,
        }),
        adminApi.getEmailDiagnostics().catch(() => null),
      ]);
      setOverview(oData);
      setProperties(pData.properties || []);
      setUsers(uData.users || []);
      setReports(rData.reports || []);
      setVerifications(vData.verifications || []);
      setAuditLogs(aData.logs || []);
      setUnverifiedLocations(lData.entries || []);
      setAdminReviews(revData.reviews || []);
      setFeedbacks(fbData.feedbacks || []);
      if (emailDiag) setEmailDiagnostics(emailDiag);
      await loadDirectory();
    } catch (err: any) {
      console.error('Failed to load admin dashboard:', err);
      setLoadError(err?.message || 'Unable to load admin platform data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userSearch, locationStatusFilter, reviewModFilter, fbCategoryFilter, fbStatusFilter, fbSearch, fbStartDate, fbEndDate]);

  const handleOpenFeedbackDetail = (fb: UserFeedback) => {
    setSelectedFeedback(fb);
    setFbNextStatus(fb.status);
    setFbReplyDraft(fb.adminReply || '');
    setFbInternalNoteDraft('');
  };

  const handleSaveFeedbackUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback) return;
    setFbSaving(true);
    setFbBanner(null);
    try {
      const res = await adminApi.updateFeedback(selectedFeedback.id, {
        status: fbNextStatus,
        adminReply: fbReplyDraft.trim() || undefined,
        internalNote: fbInternalNoteDraft.trim() || undefined,
      });
      setSelectedFeedback(res.feedback);
      setFbInternalNoteDraft('');
      setFbBanner(`Feedback #${selectedFeedback.id.slice(0, 8)} updated cleanly.`);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to update feedback.');
    } finally {
      setFbSaving(false);
    }
  };

  const handleModerateReviewAction = async (
    reviewId: string,
    moderationStatus: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN',
    reportStatus: 'RESOLVED' | 'DISMISSED'
  ) => {
    try {
      await adminApi.moderateReview(reviewId, {
        moderationStatus,
        reportStatus,
        adminNotes: `Admin set review status to ${moderationStatus}`,
      });
      setReviewModBanner(`Review updated to ${moderationStatus}.`);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to moderate review.');
    }
  };

  const handleVerifyLocationAction = async (
    entry: UnverifiedLocationEntry,
    action: 'APPROVE' | 'MATCH' | 'REJECT'
  ) => {
    setLocBanner(null);
    const correctedName = (correctedInputs[entry.id] ?? (entry.correctedName || entry.enteredName)).trim();
    const targetLocationId = matchSelections[entry.id];
    const adminNotes = locationNotes[entry.id]?.trim();

    if (action === 'MATCH' && !targetLocationId) {
      setLocBanner({
        type: 'error',
        text: 'Select an existing official candidate location before clicking Match Official.',
      });
      return;
    }

    setLocActionLoadingId(entry.id);
    try {
      const res = await adminApi.verifyManualLocation(entry.id, {
        action,
        correctedName: correctedName || undefined,
        targetLocationId: action === 'MATCH' ? targetLocationId : undefined,
        adminNotes: adminNotes || undefined,
      });
      setLocBanner({
        type: 'success',
        text: `Location "${entry.enteredName}" ${action.toLowerCase()}d (${res.affectedProperties} property updated).`,
      });
      await loadData();
    } catch (err: any) {
      setLocBanner({
        type: 'error',
        text: err?.message || `Failed to ${action.toLowerCase()} location entry.`,
      });
    } finally {
      setLocActionLoadingId(null);
    }
  };

  const handleModeration = async (propertyId: string, status: 'APPROVED' | 'REJECTED') => {
    let reason = '';
    if (status === 'REJECTED') {
      const promptRes = prompt('Reason for rejection:');
      if (!promptRes) return;
      reason = promptRes;
    }
    try {
      await adminApi.updateModeration(propertyId, status, reason);
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, moderationStatus: status, rejectionReason: reason } : p))
      );
      alert(`Property listing ${status.toLowerCase()} successfully.`);
    } catch (err: any) {
      alert(err.message || 'Failed to update moderation status.');
    }
  };

  const handleTogglePropertyStatus = async (propertyId: string, targetStatus: 'AVAILABLE' | 'PAUSED') => {
    if (propertyActionLoadingId) return;
    setPropertyActionLoadingId(propertyId);
    try {
      await adminApi.updatePropertyStatus(propertyId, targetStatus);
      setProperties((prev) =>
        prev.map((p) =>
          p.id === propertyId
            ? {
                ...p,
                status: targetStatus,
                moderationStatus: targetStatus === 'AVAILABLE' ? 'APPROVED' : p.moderationStatus,
              }
            : p
        )
      );
    } catch (err: any) {
      alert(err.message || `Failed to update property status to ${targetStatus}`);
    } finally {
      setPropertyActionLoadingId(null);
    }
  };

  const handleUserStatus = async (userId: string, status: 'ACTIVE' | 'SUSPENDED') => {
    if (!window.confirm(`Are you sure you want to change user status to ${status}?`)) return;
    try {
      await adminApi.updateUserStatus(userId, status);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, accountStatus: status } : u))
      );
    } catch (err: any) {
      alert(err.message || 'Failed to update user status.');
    }
  };

  const handleResolveReport = async (reportId: string, status: 'RESOLVED' | 'DISMISSED', takeDown = false) => {
    try {
      await adminApi.updateReport(reportId, status, undefined, takeDown);
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status } : r))
      );
      alert(`Report marked as ${status.toLowerCase()}.`);
    } catch (err: any) {
      alert(err.message || 'Failed to update report.');
    }
  };

  const handleOwnerVerification = async (verifId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await adminApi.updateOwnerVerification(verifId, status);
      setVerifications((prev) =>
        prev.map((v) => (v.id === verifId ? { ...v, status } : v))
      );
      alert(`Verification ${status.toLowerCase()}.`);
    } catch (err: any) {
      alert(err.message || 'Failed to update verification.');
    }
  };

  return (
    <div className="bg-gray-50 min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <BrandLogo size="sm" surface="dark" className="self-start sm:self-auto" />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold uppercase rounded-md">
                  Admin Control Portal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">HomeFinder Administration</h1>
              <p className="text-xs text-slate-400">
                Manage platform integrity, user accounts, listing moderation, and audit logs.
              </p>
            </div>
          </div>
          <button
            onClick={loadData}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold self-start sm:self-auto border border-slate-700"
          >
            Refresh Platform Data
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap border-b border-gray-200 gap-2 sm:gap-6 text-xs sm:text-sm font-semibold">
          {[
            { id: 'overview', label: 'Overview Metrics', icon: Building },
            { id: 'moderation', label: `Moderation (${overview?.pendingProperties || 0})`, icon: ShieldAlert },
            { id: 'users', label: `Users (${overview?.totalUsers || 0})`, icon: Users },
            { id: 'reports', label: `Reports (${overview?.reportedProperties || 0})`, icon: Flag },
            { id: 'verifications', label: 'Landlord Verification', icon: ShieldCheck },
            { id: 'locations', label: `Location Verification (${overview?.unverifiedLocations || 0})`, icon: MapPin },
            { id: 'reviews', label: `Review Moderation (${overview?.flaggedReviewsCount || 0})`, icon: Star },
            { id: 'feedback', label: `Feedback (${overview?.pendingFeedbackCount || 0})`, icon: MessageSquarePlus },
            { id: 'audit', label: 'Audit Logs', icon: History },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`pb-3 px-2 flex items-center gap-1.5 border-b-2 transition ${
                activeTab === item.id
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </div>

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
          <div className="py-24 flex justify-center">
            <LoadingSpinner size="lg" />
          </div>
        ) : (
          <div>
            {/* 1. Overview Tab */}
            {activeTab === 'overview' && overview && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-xs font-bold text-slate-500 uppercase">Total Users</span>
                    <div className="text-2xl font-black text-slate-900 mt-2">{overview.totalUsers}</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {overview.totalTenants} Tenants • {overview.totalOwners} Owners
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-xs font-bold text-slate-500 uppercase">Active Properties</span>
                    <div className="text-2xl font-black text-slate-900 mt-2">{overview.totalProperties}</div>
                    <div className="text-[11px] text-emerald-600 font-semibold mt-1">Live in search</div>
                  </div>

                  <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-xs font-bold text-slate-500 uppercase">Pending Review</span>
                    <div className="text-2xl font-black text-amber-600 mt-2">
                      {overview.pendingProperties}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Listings awaiting moderation</div>
                  </div>

                  <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-xs font-bold text-slate-500 uppercase">Active Reports</span>
                    <div className="text-2xl font-black text-rose-600 mt-2">
                      {overview.reportedProperties}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">Flagged listings</div>
                  </div>
                </div>

                {/* Live India-Wide Location Database Counts */}
                {overview.locationCounts && (
                  <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-blue-600" />
                        Live India Location Directory (Dynamic DB Counts)
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('locations');
                          setLocSubTab('directory');
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        Manage All Locations →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.states}</div>
                        <div className="text-[11px] font-semibold text-slate-500">States & UTs</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.districts}</div>
                        <div className="text-[11px] font-semibold text-slate-500">Districts</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.subdistricts}</div>
                        <div className="text-[11px] font-semibold text-slate-500">Talukas / Tehsils</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.villages}</div>
                        <div className="text-[11px] font-semibold text-slate-500">Towns & Villages</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.localities}</div>
                        <div className="text-[11px] font-semibold text-slate-500">Localities</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-lg font-black text-slate-900">{overview.locationCounts.pincodes}</div>
                        <div className="text-[11px] font-semibold text-slate-500">PIN Codes</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Production Email (SMTP) & Persistent Media Storage Diagnostics */}
                {emailDiagnostics && (
                  <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          SMTP Email & Persistent Image Storage Diagnostics
                        </h3>
                        <p className="text-xs text-slate-500">
                          Live server readiness checks (credentials remain private in backend env).
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="email"
                          value={testEmailTo}
                          onChange={(e) => setTestEmailTo(e.target.value)}
                          placeholder="Optional recipient email..."
                          className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          disabled={testEmailSending}
                          onClick={async () => {
                            setTestEmailSending(true);
                            setTestEmailResult(null);
                            try {
                              const res: any = await adminApi.sendTestEmail(testEmailTo.trim() || undefined);
                              setTestEmailResult({
                                type: 'success',
                                text: res?.message || 'Test diagnostic email delivered!',
                              });
                              const fresh = await adminApi.getEmailDiagnostics().catch(() => null);
                              if (fresh) setEmailDiagnostics(fresh);
                            } catch (err: any) {
                              setTestEmailResult({
                                type: 'error',
                                text: err?.message || 'Failed to send test email.',
                              });
                            } finally {
                              setTestEmailSending(false);
                            }
                          }}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold"
                        >
                          {testEmailSending ? 'Sending...' : 'Send Test Email'}
                        </button>
                      </div>
                    </div>

                    {testEmailResult && (
                      <div
                        className={`p-3 rounded-xl text-xs font-semibold border ${
                          testEmailResult.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {testEmailResult.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">
                            Email Transport ({emailDiagnostics.smtp?.provider === 'brevo_https'
                              ? 'Brevo HTTPS'
                              : emailDiagnostics.smtp?.provider === 'resend_https'
                              ? 'Resend HTTPS'
                              : `${emailDiagnostics.smtp?.host}:${emailDiagnostics.smtp?.port}`})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              emailDiagnostics.smtp?.verified
                                ? 'bg-emerald-100 text-emerald-800'
                                : emailDiagnostics.smtp?.configured
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {emailDiagnostics.smtp?.verified
                              ? 'Verified'
                              : emailDiagnostics.smtp?.configured
                              ? 'Configured (Unverified)'
                              : 'Not Configured'}
                          </span>
                        </div>
                        <div className="text-slate-600">{emailDiagnostics.smtp?.statusMessage}</div>
                        <div className="text-[11px] text-slate-500">
                          Frontend Link Target: {emailDiagnostics.smtp?.frontendUrl}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">Property Media Storage</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              emailDiagnostics.storage?.cloudinaryConfigured
                                ? 'bg-emerald-100 text-emerald-800'
                                : emailDiagnostics.storage?.persistentRequired
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {emailDiagnostics.storage?.cloudinaryConfigured
                              ? 'Cloudinary Active'
                              : emailDiagnostics.storage?.persistentRequired
                              ? 'Cloudinary Missing (Required)'
                              : 'Local Dev Storage'}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Provider: <span className="font-semibold">{emailDiagnostics.storage?.provider}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Recent Emails Logged: {emailDiagnostics.recentEmailLogs?.length || 0}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. Moderation Tab */}
            {activeTab === 'moderation' && (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-slate-500 uppercase tracking-wider font-semibold">
                      <tr>
                        <th className="p-4">Property</th>
                        <th className="p-4">Owner</th>
                        <th className="p-4">Rent</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Moderation Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {properties.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/50">
                          <td className="p-4">
                            <div className="font-bold text-slate-900 text-sm line-clamp-1">{p.title}</div>
                            <div className="text-slate-500 text-[11px]">
                              {p.locality}, {p.city} • {p.bedrooms} BHK ({p.area} sqft)
                            </div>
                          </td>

                          <td className="p-4">
                            <div className="font-semibold text-slate-800">{p.owner?.fullName}</div>
                            <div className="text-slate-400 text-[11px]">{p.owner?.email}</div>
                          </td>

                          <td className="p-4 font-bold text-slate-800">
                            ₹{Number(p.monthlyRent).toLocaleString('en-IN')}
                          </td>

                          <td className="p-4 space-y-1">
                            <div>
                              {p.status === 'AVAILABLE' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                  Active (Available)
                                </span>
                              ) : p.status === 'PAUSED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  <Pause className="w-2.5 h-2.5" />
                                  Inactive (Paused)
                                </span>
                              ) : p.status === 'RENTED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                  Rented Out
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                                  Draft
                                </span>
                              )}
                            </div>
                            <div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                  p.moderationStatus === 'APPROVED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : p.moderationStatus === 'REJECTED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                Mod: {p.moderationStatus}
                              </span>
                            </div>
                          </td>

                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2 flex-wrap">
                              <Link
                                to={`/properties/${p.id}`}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                                title="Inspect Property"
                              >
                                <Eye className="w-4 h-4" />
                              </Link>

                              {/* Admin Activation / Deactivation Controls */}
                              {p.status === 'AVAILABLE' ? (
                                <button
                                  type="button"
                                  disabled={propertyActionLoadingId === p.id}
                                  onClick={() => handleTogglePropertyStatus(p.id, 'PAUSED')}
                                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg font-bold flex items-center gap-1 border border-amber-200 transition disabled:opacity-50 text-xs"
                                  title="Deactivate listing from public view"
                                >
                                  <Pause className="w-3 h-3" /> Deactivate Property
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={propertyActionLoadingId === p.id}
                                  onClick={() => handleTogglePropertyStatus(p.id, 'AVAILABLE')}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1 shadow-xs transition disabled:opacity-50 text-xs"
                                  title="Activate listing and approve for public view"
                                >
                                  <Play className="w-3 h-3" /> Activate Property
                                </button>
                              )}

                              {p.moderationStatus !== 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => handleModeration(p.id, 'APPROVED')}
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1 text-xs"
                                >
                                  <Check className="w-3.5 h-3.5" /> Approve
                                </button>
                              )}
                              {p.moderationStatus !== 'REJECTED' && (
                                <button
                                  type="button"
                                  onClick={() => handleModeration(p.id, 'REJECTED')}
                                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold flex items-center gap-1 text-xs"
                                >
                                  <X className="w-3.5 h-3.5" /> Reject
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. User Management Tab */}
            {activeTab === 'users' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-gray-200 max-w-md">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user by name, email, or phone..."
                    className="w-full text-xs font-semibold focus:outline-none"
                  />
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b border-gray-200 text-slate-500 uppercase font-semibold">
                        <tr>
                          <th className="p-4">User</th>
                          <th className="p-4">Role</th>
                          <th className="p-4">Account Status</th>
                          <th className="p-4">Joined Date</th>
                          <th className="p-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {users.map((u) => (
                          <tr key={u.id} className="hover:bg-slate-50/50">
                            <td className="p-4">
                              <div className="font-bold text-slate-900">{u.fullName}</div>
                              <div className="text-slate-500">{u.email}</div>
                              {u.phone && <div className="text-slate-400 text-[10px]">{u.phone}</div>}
                            </td>

                            <td className="p-4">
                              <span className="px-2 py-0.5 bg-gray-100 text-slate-700 font-bold rounded-md">
                                {u.role}
                              </span>
                            </td>

                            <td className="p-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  u.accountStatus === 'ACTIVE'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {u.accountStatus}
                              </span>
                            </td>

                            <td className="p-4 text-slate-500">
                              {new Date(u.createdAt).toLocaleDateString()}
                            </td>

                            <td className="p-4 text-right">
                              {u.role !== 'ADMIN' && (
                                <button
                                  onClick={() =>
                                    handleUserStatus(
                                      u.id,
                                      u.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
                                    )
                                  }
                                  className={`px-3 py-1 rounded-lg font-bold text-xs ${
                                    u.accountStatus === 'ACTIVE'
                                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >
                                  {u.accountStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* 4. Reports Tab */}
            {activeTab === 'reports' && (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                {reports.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-400">
                    No active property reports filed.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b border-gray-200 text-slate-500 uppercase font-semibold">
                        <tr>
                          <th className="p-4">Flagged Property</th>
                          <th className="p-4">Reporter</th>
                          <th className="p-4">Reason & Details</th>
                          <th className="p-4">Status</th>
                          <th className="p-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {reports.map((r) => (
                          <tr key={r.id}>
                            <td className="p-4">
                              <Link
                                to={`/properties/${r.property?.id}`}
                                className="font-bold text-slate-900 hover:text-blue-600"
                              >
                                {r.property?.title}
                              </Link>
                              <div className="text-[11px] text-slate-500">
                                Owner: {r.property?.owner?.fullName}
                              </div>
                            </td>

                            <td className="p-4">
                              <div className="font-semibold text-slate-800">{r.reporter?.fullName}</div>
                              <div className="text-slate-400">{r.reporter?.email}</div>
                            </td>

                            <td className="p-4 max-w-xs">
                              <div className="font-bold text-rose-700">{r.reason}</div>
                              {r.details && <div className="text-slate-600 mt-0.5">"{r.details}"</div>}
                            </td>

                            <td className="p-4">
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px]">
                                {r.status}
                              </span>
                            </td>

                            <td className="p-4 text-right">
                              {r.status === 'PENDING' && (
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleResolveReport(r.id, 'DISMISSED')}
                                    className="px-2.5 py-1 text-slate-600 hover:bg-gray-100 rounded-lg"
                                  >
                                    Dismiss
                                  </button>
                                  <button
                                    onClick={() => handleResolveReport(r.id, 'RESOLVED', true)}
                                    className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold"
                                  >
                                    Take Down Listing
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 5. Landlord Verifications Tab */}
            {activeTab === 'verifications' && (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                {verifications.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-400">
                    No landlord verification documents submitted.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b border-gray-200 text-slate-500 uppercase font-semibold">
                        <tr>
                          <th className="p-4">Landlord</th>
                          <th className="p-4">Document Type</th>
                          <th className="p-4">Proof Link</th>
                          <th className="p-4">Status</th>
                          <th className="p-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {verifications.map((v) => (
                          <tr key={v.id}>
                            <td className="p-4">
                              <div className="font-bold text-slate-900">{v.user?.fullName}</div>
                              <div className="text-slate-500">{v.user?.email}</div>
                            </td>

                            <td className="p-4 font-semibold text-slate-800">{v.documentType}</td>

                            <td className="p-4">
                              <a
                                href={v.documentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-600 hover:underline font-semibold"
                              >
                                View Document ↗
                              </a>
                            </td>

                            <td className="p-4">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700">
                                {v.status}
                              </span>
                            </td>

                            <td className="p-4 text-right">
                              {v.status === 'PENDING' && (
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleOwnerVerification(v.id, 'APPROVED')}
                                    className="px-3 py-1 bg-emerald-600 text-white rounded-lg font-bold"
                                  >
                                    Verify Landlord
                                  </button>
                                  <button
                                    onClick={() => handleOwnerVerification(v.id, 'REJECTED')}
                                    className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 6. Manual Location Verification & Directory Management Tab */}
            {activeTab === 'locations' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLocSubTab('queue')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                      locSubTab === 'queue'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-gray-200 text-slate-700 hover:bg-gray-50'
                    }`}
                  >
                    Unverified Submissions ({overview?.unverifiedLocations || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocSubTab('directory');
                      loadDirectory();
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                      locSubTab === 'directory'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-gray-200 text-slate-700 hover:bg-gray-50'
                    }`}
                  >
                    All-India Location Directory ({overview?.locationCounts?.states || dirStates.length} States/UTs)
                  </button>
                </div>

                {locSubTab === 'directory' ? (
                  <div className="space-y-4">
                    {/* Add New Official Location Form */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newLocName.trim()) return;
                        setDirSaving(true);
                        setLocBanner(null);
                        try {
                          const res = await adminApi.createLocation({
                            level: newLocLevel,
                            name: newLocName.trim(),
                            code: newLocCode.trim() || undefined,
                            stateId: dirStateId || undefined,
                            districtId: dirDistrictId || undefined,
                            subdistrictId: dirSubdistrictId || undefined,
                            isUrban: newLocIsUrban,
                          });
                          setLocBanner({ type: 'success', text: res.location?.name ? `Added "${res.location.name}" successfully.` : 'Location added.' });
                          setNewLocName('');
                          setNewLocCode('');
                          await loadData();
                        } catch (err: any) {
                          setLocBanner({ type: 'error', text: err?.message || 'Failed to add location.' });
                        } finally {
                          setDirSaving(false);
                        }
                      }}
                      className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3"
                    >
                      <h4 className="font-bold text-slate-900 text-sm">Add Location to All-India Directory</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                        <select
                          value={newLocLevel}
                          onChange={(e) => setNewLocLevel(e.target.value as any)}
                          className="px-3 py-2 rounded-xl border border-gray-200 bg-white font-semibold"
                        >
                          <option value="STATE">State / UT</option>
                          <option value="DISTRICT">District (under selected State)</option>
                          <option value="TALUKA">Taluka / Subdistrict (under District)</option>
                          <option value="VILLAGE">Town / Village (under Taluka)</option>
                        </select>
                        <input
                          type="text"
                          value={newLocName}
                          onChange={(e) => setNewLocName(e.target.value)}
                          placeholder="Location Name *"
                          className="px-3 py-2 rounded-xl border border-gray-200"
                          required
                        />
                        {newLocLevel === 'STATE' && (
                          <input
                            type="text"
                            value={newLocCode}
                            onChange={(e) => setNewLocCode(e.target.value)}
                            placeholder="State Code (e.g. MH)"
                            className="px-3 py-2 rounded-xl border border-gray-200 font-mono uppercase"
                          />
                        )}
                        {newLocLevel === 'VILLAGE' && (
                          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newLocIsUrban}
                              onChange={(e) => setNewLocIsUrban(e.target.checked)}
                            />
                            <span>Urban Town/City</span>
                          </label>
                        )}
                        <button
                          type="submit"
                          disabled={dirSaving}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold disabled:opacity-50"
                        >
                          {dirSaving ? 'Adding...' : 'Add Location'}
                        </button>
                      </div>
                    </form>

                    {locBanner && (
                      <div
                        className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
                          locBanner.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        <span>{locBanner.text}</span>
                        <button type="button" onClick={() => setLocBanner(null)}>
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Dynamic Hierarchy Browser */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {/* States */}
                      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-2 max-h-[480px] overflow-y-auto">
                        <div className="text-xs font-bold uppercase text-slate-500">
                          States & UTs ({dirStates.length})
                        </div>
                        {dirStates.map((st) => (
                          <div
                            key={st.id}
                            className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                              dirStateId === st.id ? 'border-blue-500 bg-blue-50' : 'border-gray-100 hover:bg-slate-50'
                            }`}
                            onClick={() => {
                              setDirStateId(st.id);
                              setDirDistrictId('');
                              setDirSubdistrictId('');
                              loadDirectory(st.id, '', '');
                            }}
                          >
                            <div className="truncate">
                              <span className="font-bold text-slate-900">{st.name}</span>
                              <span className="text-[10px] text-slate-400 ml-1">({st._count?.districts || 0})</span>
                            </div>
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await adminApi.toggleLocationStatus('STATE', st.id);
                                await loadDirectory();
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                st.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                              }`}
                            >
                              {st.isActive ? 'Active' : 'Off'}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Districts */}
                      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-2 max-h-[480px] overflow-y-auto">
                        <div className="text-xs font-bold uppercase text-slate-500">
                          Districts ({dirDistricts.length})
                        </div>
                        {!dirStateId ? (
                          <p className="text-xs text-slate-400">Select a State / UT</p>
                        ) : dirDistricts.length === 0 ? (
                          <p className="text-xs text-slate-400">No districts found</p>
                        ) : (
                          dirDistricts.map((d) => (
                            <div
                              key={d.id}
                              className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                                dirDistrictId === d.id ? 'border-blue-500 bg-blue-50' : 'border-gray-100 hover:bg-slate-50'
                              }`}
                              onClick={() => {
                                setDirDistrictId(d.id);
                                setDirSubdistrictId('');
                                loadDirectory(dirStateId, d.id, '');
                              }}
                            >
                              <div className="truncate">
                                <span className="font-bold text-slate-900">{d.name}</span>
                                <span className="text-[10px] text-slate-400 ml-1">({d._count?.subdistricts || 0})</span>
                              </div>
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await adminApi.toggleLocationStatus('DISTRICT', d.id);
                                  await loadDirectory();
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  d.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                                }`}
                              >
                                {d.isActive ? 'Active' : 'Off'}
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Talukas */}
                      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-2 max-h-[480px] overflow-y-auto">
                        <div className="text-xs font-bold uppercase text-slate-500">
                          Talukas / Subdistricts ({dirSubdistricts.length})
                        </div>
                        {!dirDistrictId ? (
                          <p className="text-xs text-slate-400">Select a District</p>
                        ) : dirSubdistricts.length === 0 ? (
                          <p className="text-xs text-slate-400">No talukas in directory</p>
                        ) : (
                          dirSubdistricts.map((sub) => (
                            <div
                              key={sub.id}
                              className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                                dirSubdistrictId === sub.id ? 'border-blue-500 bg-blue-50' : 'border-gray-100 hover:bg-slate-50'
                              }`}
                              onClick={() => {
                                setDirSubdistrictId(sub.id);
                                loadDirectory(dirStateId, dirDistrictId, sub.id);
                              }}
                            >
                              <div className="truncate">
                                <span className="font-bold text-slate-900">{sub.name}</span>
                                <span className="text-[10px] text-slate-400 ml-1">({sub._count?.villages || 0})</span>
                              </div>
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await adminApi.toggleLocationStatus('SUBDISTRICT', sub.id);
                                  await loadDirectory();
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  sub.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                                }`}
                              >
                                {sub.isActive ? 'Active' : 'Off'}
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Towns & Villages */}
                      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-2 max-h-[480px] overflow-y-auto">
                        <div className="text-xs font-bold uppercase text-slate-500">
                          Towns & Villages ({dirVillages.length})
                        </div>
                        {!dirSubdistrictId ? (
                          <p className="text-xs text-slate-400">Select a Taluka</p>
                        ) : dirVillages.length === 0 ? (
                          <p className="text-xs text-slate-400">No settlements listed yet</p>
                        ) : (
                          dirVillages.map((v) => (
                            <div
                              key={v.id}
                              className="p-2 rounded-xl border border-gray-100 text-xs flex items-center justify-between gap-2"
                            >
                              <span className="truncate font-medium text-slate-800">
                                {v.name} {v.isUrban ? '(Town)' : ''}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminApi.toggleLocationStatus('VILLAGE', v.id);
                                  await loadDirectory();
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  v.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                                }`}
                              >
                                {v.isActive ? 'Active' : 'Off'}
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      Manual Location Review Queue
                    </h3>
                    <p className="text-xs text-slate-500">
                      Review owner-entered Districts, Talukas, Villages, Towns, and Localities. Match to official LGD names or approve verified new locations (no fake LGD codes created).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['UNVERIFIED', 'APPROVED', 'MATCHED', 'REJECTED', 'ALL'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setLocationStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                          locationStatusFilter === st
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 text-slate-600 hover:bg-gray-200'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {locBanner && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
                      locBanner.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    <span>{locBanner.text}</span>
                    <button type="button" onClick={() => setLocBanner(null)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {unverifiedLocations.length === 0 ? (
                  <div className="bg-white p-10 rounded-2xl border border-gray-200 text-center space-y-2">
                    <MapPin className="w-8 h-8 text-emerald-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">
                      No {locationStatusFilter !== 'ALL' ? locationStatusFilter.toLowerCase() : ''} manual location entries
                    </p>
                    <p className="text-xs text-slate-500">
                      New owner-submitted missing districts, talukas, villages, or localities will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {unverifiedLocations.map((entry) => {
                      const isProcessing = locActionLoadingId === entry.id;
                      const editedSpelling =
                        correctedInputs[entry.id] ?? (entry.correctedName || entry.enteredName);
                      const parentContext = [
                        entry.stateRel?.name || entry.property?.state,
                        entry.districtRel?.name || entry.property?.manualDistrictName,
                        entry.subdistrictRel?.name || entry.property?.manualTalukaName,
                      ]
                        .filter(Boolean)
                        .join(' → ');

                      return (
                        <div
                          key={entry.id}
                          className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                                  {entry.level}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    entry.status === 'UNVERIFIED'
                                      ? 'bg-amber-100 text-amber-800'
                                      : entry.status === 'APPROVED' || entry.status === 'MATCHED'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {entry.status}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500">
                                  Submitted {entry.submissionCount} time{entry.submissionCount === 1 ? '' : 's'}
                                </span>
                              </div>
                              <div className="text-sm font-bold text-slate-900">
                                Entered Name: &quot;{entry.enteredName}&quot;
                                {entry.correctedName && entry.correctedName !== entry.enteredName && (
                                  <span className="ml-2 text-xs text-emerald-700 font-semibold">
                                    → Corrected/Resolved: &quot;{entry.correctedName}&quot;
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-600">
                                <span className="font-semibold">Parent Context:</span>{' '}
                                {parentContext || 'No parent selected'}
                                {entry.pincode && <span className="ml-2 font-mono">PIN: {entry.pincode}</span>}
                              </div>
                              {entry.property && (
                                <div className="text-xs text-slate-500 flex items-center gap-2">
                                  <span>Property:</span>
                                  <Link
                                    to={`/properties/${entry.property.id}`}
                                    className="font-semibold text-blue-600 hover:underline"
                                  >
                                    {entry.property.title}
                                  </Link>
                                  {entry.property.owner && (
                                    <span>({entry.property.owner.fullName})</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-gray-100">
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                Edit / Correct Spelling
                              </label>
                              <input
                                type="text"
                                value={editedSpelling}
                                onChange={(e) =>
                                  setCorrectedInputs((prev) => ({
                                    ...prev,
                                    [entry.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                Match to Official Location (Optional)
                              </label>
                              <select
                                value={matchSelections[entry.id] || ''}
                                onChange={(e) =>
                                  setMatchSelections((prev) => ({
                                    ...prev,
                                    [entry.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white"
                              >
                                <option value="">
                                  {entry.candidates && entry.candidates.length > 0
                                    ? 'Select official match...'
                                    : 'No close official candidates found'}
                                </option>
                                {(entry.candidates || []).map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name} {c.subtitle ? `(${c.subtitle})` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                Admin Verification Notes
                              </label>
                              <input
                                type="text"
                                value={locationNotes[entry.id] ?? (entry.adminNotes || '')}
                                onChange={(e) =>
                                  setLocationNotes((prev) => ({
                                    ...prev,
                                    [entry.id]: e.target.value,
                                  }))
                                }
                                placeholder="e.g. Verified local gram panchayat name"
                                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleVerifyLocationAction(entry, 'APPROVE')}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve Location
                            </button>
                            <button
                              type="button"
                              disabled={isProcessing || !matchSelections[entry.id]}
                              onClick={() => handleVerifyLocationAction(entry, 'MATCH')}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Match Official
                            </button>
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleVerifyLocationAction(entry, 'REJECT')}
                              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                  </div>
                )}
              </div>
            )}

            {/* 7. Review Moderation Tab */}
            {activeTab === 'reviews' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Property Review Moderation</h3>
                    <p className="text-xs text-slate-500">
                      Review flagged or reported tenant reviews. Keep genuine negative feedback published unless it violates guidelines.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['ALL', 'REPORTED', 'FLAGGED', 'PUBLISHED', 'HIDDEN'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReviewModFilter(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                          reviewModFilter === st
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 text-slate-600 hover:bg-gray-200'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {reviewModBanner && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold">
                    {reviewModBanner}
                  </div>
                )}

                {adminReviews.length === 0 ? (
                  <div className="bg-white p-10 rounded-2xl border border-gray-200 text-center text-xs text-slate-500">
                    No reviews match the selected moderation filter.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {adminReviews.map((r) => (
                      <div
                        key={r.id}
                        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/properties/${r.propertyId}`}
                              className="font-bold text-slate-900 hover:text-blue-600 text-sm"
                            >
                              {r.property?.title}
                            </Link>
                            <div className="text-xs text-slate-500">
                              Author: <strong>{r.user?.fullName}</strong> ({r.user?.email}) • Rating:{' '}
                              <strong>{r.overallRating}/5</strong>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              r.moderationStatus === 'PUBLISHED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.moderationStatus === 'FLAGGED'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {r.moderationStatus}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed">{r.comment}</p>

                        {r.reports && r.reports.length > 0 && (
                          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                            <div className="font-bold text-amber-900">
                              Reports ({r.reports.length})
                            </div>
                            {r.reports.map((rep: any) => (
                              <div key={rep.id} className="text-amber-800">
                                • <strong>{rep.reason}</strong> by {rep.reporter?.fullName} ({rep.reporter?.role})
                                {rep.details ? ` — "${rep.details}"` : ''} [{rep.status}]
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => handleModerateReviewAction(r.id, 'PUBLISHED', 'DISMISSED')}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
                          >
                            Approve & Keep Published
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerateReviewAction(r.id, 'HIDDEN', 'RESOLVED')}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
                          >
                            Hide Review
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 8. Feedback Management Tab */}
            {activeTab === 'feedback' && (
              <div className="space-y-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        User Feedback & Suggestions Management
                      </h3>
                      <p className="text-xs text-slate-500">
                        Filter feedback by category, status, date range, or subject/ID. Internal admin notes stay private.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFbCategoryFilter('ALL');
                        setFbStatusFilter('ALL');
                        setFbSearch('');
                        setFbStartDate('');
                        setFbEndDate('');
                      }}
                      className="text-xs text-rose-600 font-bold hover:underline"
                    >
                      Reset Filters
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                    <input
                      type="text"
                      value={fbSearch}
                      onChange={(e) => setFbSearch(e.target.value)}
                      placeholder="Search subject or ID..."
                      className="px-3 py-2 rounded-xl border border-gray-200"
                    />
                    <select
                      value={fbCategoryFilter}
                      onChange={(e) => setFbCategoryFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    >
                      <option value="ALL">All Categories</option>
                      {FEEDBACK_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={fbStatusFilter}
                      onChange={(e) => setFbStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="NEW">New</option>
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                    <input
                      type="date"
                      value={fbStartDate}
                      onChange={(e) => setFbStartDate(e.target.value)}
                      title="From date"
                      className="px-3 py-2 rounded-xl border border-gray-200"
                    />
                    <input
                      type="date"
                      value={fbEndDate}
                      onChange={(e) => setFbEndDate(e.target.value)}
                      title="To date"
                      className="px-3 py-2 rounded-xl border border-gray-200"
                    />
                  </div>
                </div>

                {fbBanner && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex justify-between items-center">
                    <span>{fbBanner}</span>
                    <button type="button" onClick={() => setFbBanner(null)}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* List */}
                  <div className="lg:col-span-7 space-y-3">
                    {feedbacks.length === 0 ? (
                      <div className="bg-white p-10 rounded-2xl border border-gray-200 text-center text-xs text-slate-500">
                        No feedback entries match your filters.
                      </div>
                    ) : (
                      feedbacks.map((fb) => (
                        <div
                          key={fb.id}
                          onClick={() => handleOpenFeedbackDetail(fb)}
                          className={`bg-white p-4 rounded-2xl border cursor-pointer transition space-y-2 ${
                            selectedFeedback?.id === fb.id
                              ? 'border-blue-500 ring-2 ring-blue-500/20'
                              : 'border-gray-200 hover:border-blue-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-slate-400">
                              #{fb.id.slice(0, 8)}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full text-[10px] font-bold">
                              {fb.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 text-sm">{fb.subject}</div>
                          <div className="text-xs text-slate-500 flex flex-wrap gap-2">
                            <span>
                              {FEEDBACK_CATEGORIES.find((c) => c.value === fb.category)?.label ||
                                fb.category}
                            </span>
                            <span>• By {fb.user?.fullName || 'User'} ({fb.user?.role})</span>
                            <span>• {new Date(fb.createdAt).toLocaleDateString('en-IN')}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Detail & Management Panel */}
                  <div className="lg:col-span-5">
                    {selectedFeedback ? (
                      <form
                        onSubmit={handleSaveFeedbackUpdate}
                        className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4 sticky top-24"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-3">
                          <div>
                            <div className="text-[10px] font-mono text-slate-400">
                              ID: {selectedFeedback.id}
                            </div>
                            <h4 className="font-bold text-slate-900 text-sm mt-0.5">
                              {selectedFeedback.subject}
                            </h4>
                            <div className="text-xs text-slate-500">
                              From: {selectedFeedback.user?.fullName} ({selectedFeedback.user?.email})
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedFeedback(null)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl whitespace-pre-line">
                          {selectedFeedback.description}
                        </div>

                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                          <span>Submitted: {new Date(selectedFeedback.createdAt).toLocaleString()}</span>
                          {selectedFeedback.resolvedAt && (
                            <span>Resolved: {new Date(selectedFeedback.resolvedAt).toLocaleString()}</span>
                          )}
                          {selectedFeedback.contactPreference && (
                            <span>Prefers: {selectedFeedback.contactPreference}</span>
                          )}
                        </div>

                        {selectedFeedback.attachments && selectedFeedback.attachments.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-slate-600">Attachments</div>
                            <div className="flex flex-wrap gap-2">
                              {selectedFeedback.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const url = await feedbackApi.fetchAttachmentBlobUrl(
                                        selectedFeedback.id,
                                        att.id
                                      );
                                      window.open(url, '_blank', 'noopener,noreferrer');
                                    } catch (err: any) {
                                      alert(err?.message || 'Unable to load attachment.');
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                                >
                                  <FileImage className="w-3 h-3" />
                                  {att.originalName || 'View Attachment'}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                          <select
                            value={fbNextStatus}
                            onChange={(e) => setFbNextStatus(e.target.value as FeedbackStatus)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold bg-white"
                          >
                            <option value="NEW">New</option>
                            <option value="UNDER_REVIEW">Under Review</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="RESOLVED">Resolved</option>
                            <option value="REJECTED">Rejected</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Reply to User (Visible to submitter & sends notification)
                          </label>
                          <textarea
                            rows={2}
                            value={fbReplyDraft}
                            onChange={(e) => setFbReplyDraft(e.target.value)}
                            placeholder="Write an update or resolution message for the user..."
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Add Internal Admin Note (Strictly Private)
                          </label>
                          <textarea
                            rows={2}
                            value={fbInternalNoteDraft}
                            onChange={(e) => setFbInternalNoteDraft(e.target.value)}
                            placeholder="Internal triage or engineering note (never shown to users)..."
                            className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40 text-xs"
                          />
                        </div>

                        {selectedFeedback.adminNotes && selectedFeedback.adminNotes.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-gray-100">
                            <div className="text-[11px] font-bold text-slate-600">
                              Internal Admin Notes ({selectedFeedback.adminNotes.length})
                            </div>
                            <div className="max-h-32 overflow-y-auto space-y-1.5">
                              {selectedFeedback.adminNotes.map((n) => (
                                <div
                                  key={n.id}
                                  className="p-2 bg-amber-50 border border-amber-100 rounded-lg text-[11px]"
                                >
                                  <div className="font-semibold text-amber-900">
                                    {n.admin?.fullName || 'Admin'} •{' '}
                                    {new Date(n.createdAt).toLocaleDateString('en-IN')}
                                  </div>
                                  <div className="text-slate-700">{n.note}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={fbSaving}
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                        >
                          {fbSaving ? 'Saving Update...' : 'Save Status & Notes'}
                        </button>
                      </form>
                    ) : (
                      <div className="bg-white p-8 rounded-2xl border border-gray-200 text-center text-xs text-slate-400">
                        Select any feedback ticket from the list to inspect details, update status, reply, or add private internal notes.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 9. Audit Logs Tab */}
            {activeTab === 'audit' && (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200 text-slate-500 uppercase font-semibold">
                      <tr>
                        <th className="p-4">Timestamp</th>
                        <th className="p-4">Action</th>
                        <th className="p-4">Entity</th>
                        <th className="p-4">Performed By</th>
                        <th className="p-4">IP Address</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-mono text-[11px]">
                      {auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/50">
                          <td className="p-4 text-slate-500">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="p-4 font-bold text-blue-700">{log.action}</td>
                          <td className="p-4 text-slate-700">
                            {log.entityType} ({log.entityId || 'N/A'})
                          </td>
                          <td className="p-4 text-slate-900 font-sans font-semibold">
                            {log.performedBy?.fullName || 'System'}
                          </td>
                          <td className="p-4 text-slate-500">{log.ipAddress || '127.0.0.1'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
