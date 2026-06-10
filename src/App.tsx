import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import Layout from './components/Layout';
import Protected from './components/Protected';

// Pages
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import HistoryPlayback from './pages/HistoryPlayback';

const App: React.FC = () => {
  return (
    <AuthProvider>
      <SocketProvider>
        <Router>
          <Layout>
            <Routes>
              {/* Public Live Tracking Map */}
              <Route path="/" element={<Dashboard />} />
              
              {/* Public History Playback */}
              <Route path="/history" element={<HistoryPlayback />} />
              
              {/* Secure Login */}
              <Route path="/login" element={<Login />} />
              
              {/* Protected Administration Panel */}
              <Route
                path="/admin"
                element={
                  <Protected allowedRoles={['admin', 'operator']}>
                    <AdminDashboard />
                  </Protected>
                }
              />
              
              {/* Fallback Catch-all redirecting to main view */}
              <Route path="*" element={<Dashboard />} />
            </Routes>
          </Layout>
        </Router>
      </SocketProvider>
    </AuthProvider>
  );
};

export default App;
