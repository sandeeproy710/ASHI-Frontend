import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedProps {
  children: React.ReactNode;
  allowedRoles?: ('admin' | 'operator')[];
}

const Protected: React.FC<ProtectedProps> = ({ children, allowedRoles }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
        <div className="text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-500 border-t-transparent mx-auto"></div>
          <p className="mt-4 font-medium text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-slate-900 text-white px-4 text-center">
        <div className="rounded-full bg-red-500/10 p-4 text-red-500 mb-4 animate-bounce">
          <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m0-6V9m0 12a9 9 0 110-18 9 9 0 010 18z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-slate-100">Access Denied</h1>
        <p className="mt-2 text-slate-400 max-w-md">
          You do not have the required permissions to view this panel. Please contact your system administrator.
        </p>
        <button
          onClick={() => window.history.back()}
          className="mt-6 rounded-lg bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700 transition"
        >
          Go Back
        </button>
      </div>
    );
  }

  return <>{children}</>;
};

export default Protected;
