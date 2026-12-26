import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { ProtectedRoute } from './components/common/ProtectedRoute';

// Public Pages
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { PropertyDetailsPage } from './pages/PropertyDetailsPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AccountPage } from './pages/AccountPage';
import { FeedbackPage } from './pages/FeedbackPage';

// Dashboards
import { TenantDashboard } from './pages/tenant/TenantDashboard';
import { OwnerDashboard } from './pages/owner/OwnerDashboard';
import { CreateListingPage } from './pages/owner/CreateListingPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <div className="min-h-screen flex flex-col bg-gray-50 text-slate-800">
          <Navbar />
          <div className="flex-1">
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/properties/:id" element={<PropertyDetailsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/account"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <AccountPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/feedback"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <FeedbackPage />
                  </ProtectedRoute>
                }
              />

              {/* Tenant & Shared Browsing Dashboard Routes (All authenticated users can browse, favorite, inquire, visit) */}
              <Route
                path="/dashboard/tenant"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <TenantDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Owner / Listing Management Routes (Any authenticated user can post & manage their own listings) */}
              <Route
                path="/dashboard/owner"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <OwnerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/owner/create-listing"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <CreateListingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/owner/edit-listing/:id"
                element={
                  <ProtectedRoute allowedRoles={['TENANT', 'OWNER', 'ADMIN']}>
                    <CreateListingPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Protected Routes */}
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <Footer />
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
