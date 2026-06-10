import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { 
  Map, 
  LayoutDashboard, 
  History, 
  LogIn, 
  LogOut, 
  Menu, 
  X, 
  Sun, 
  Moon, 
  Bus as BusIcon, 
  Wifi, 
  WifiOff 
} from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { user, isAuthenticated, logout } = useAuth();
  const { isConnected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : true; // Default to dark mode for premium look
  });
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileOpen(false);
  };

  const navItems = [
    { name: 'Live Map', path: '/', icon: Map, roles: ['public'] },
    { name: 'Admin Dashboard', path: '/admin', icon: LayoutDashboard, roles: ['admin', 'operator'] },
    { name: 'History Playback', path: '/history', icon: History, roles: ['public'] },
  ];

  const activeClass = (path: string) => {
    return location.pathname === path
      ? 'bg-brand-600 text-white shadow-md shadow-brand-500/20'
      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white';
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700">
        {/* Header */}
        <div className="flex h-16 items-center px-6 border-b border-slate-200 dark:border-slate-700 justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="rounded-lg bg-brand-600 p-2 text-white">
              <BusIcon className="h-6 w-6" />
            </div>
            <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-brand-600 to-violet-500 bg-clip-text text-transparent dark:from-brand-400 dark:to-violet-400">
              FleetTrack
            </span>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1.5 px-4 py-6 overflow-y-auto">
          {navItems.map((item) => {
            // Check roles
            const isPublic = item.roles.includes('public');
            const hasRoleAccess = isAuthenticated && user && item.roles.includes(user.role);
            if (!isPublic && !hasRoleAccess) return null;

            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3.5 px-4 py-3 rounded-xl font-medium text-sm transition-all ${activeClass(
                  item.path
                )}`}
              >
                <item.icon className="h-5 w-5" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Footer Panel */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-700 space-y-4 bg-slate-50/50 dark:bg-slate-800/40">
          {/* Socket.IO Status */}
          <div className="flex items-center justify-between text-xs px-2">
            <span className="text-slate-500 dark:text-slate-400">Server Sync</span>
            <span className={`flex items-center gap-1.5 font-medium ${isConnected ? 'text-green-500' : 'text-amber-500 animate-pulse'}`}>
              {isConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5" /> Connected
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" /> Disconnected
                </>
              )}
            </span>
          </div>

          {/* User Section */}
          {isAuthenticated && user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 px-2">
                <div className="h-9 w-9 rounded-full bg-brand-500/10 text-brand-500 flex items-center justify-center font-bold text-sm">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate text-slate-800 dark:text-slate-200">{user.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{user.role}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition"
              >
                <LogOut className="h-4.5 w-4.5" /> Logout
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 transition"
            >
              <LogIn className="h-4.5 w-4.5" /> Admin Portal
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Sidebar Modal overlay */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transform transition-transform duration-300 md:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center px-6 border-b border-slate-200 dark:border-slate-700 justify-between">
          <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="rounded-lg bg-brand-600 p-2 text-white">
              <BusIcon className="h-5 w-5" />
            </div>
            <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-brand-600 to-violet-500 bg-clip-text text-transparent dark:from-brand-400 dark:to-violet-400">
              FleetTrack
            </span>
          </Link>
          <button 
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 px-4 py-6 overflow-y-auto">
          {navItems.map((item) => {
            const isPublic = item.roles.includes('public');
            const hasRoleAccess = isAuthenticated && user && item.roles.includes(user.role);
            if (!isPublic && !hasRoleAccess) return null;

            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3.5 px-4 py-3 rounded-xl font-medium text-sm transition-all ${activeClass(
                  item.path
                )}`}
              >
                <item.icon className="h-5 w-5" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-700 space-y-4 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs px-2">
            <span className="text-slate-500 dark:text-slate-400">Server Sync</span>
            <span className={`flex items-center gap-1.5 font-medium ${isConnected ? 'text-green-500' : 'text-amber-500 animate-pulse'}`}>
              {isConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>

          {isAuthenticated && user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 px-2">
                <div className="h-9 w-9 rounded-full bg-brand-500/10 text-brand-500 flex items-center justify-center font-bold text-sm">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate text-slate-800 dark:text-slate-200">{user.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{user.role}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition"
              >
                <LogOut className="h-4.5 w-4.5" /> Logout
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 transition"
            >
              <LogIn className="h-4.5 w-4.5" /> Admin Portal
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Pane */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Navbar Header */}
        <header className="flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-6 z-30">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 md:hidden"
            >
              <Menu className="h-6 w-6" />
            </button>
            <h2 className="hidden md:block text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 capitalize">
              {location.pathname === '/' ? 'Real-Time Bus Tracking Map' : location.pathname.substring(1).replace('-', ' ')}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {/* Theme Toggle Trigger */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun className="h-5 w-5 text-amber-500 animate-spin-slow" /> : <Moon className="h-5 w-5 text-indigo-600" />}
            </button>
          </div>
        </header>

        {/* Main View Area */}
        <main className="flex-1 overflow-y-auto relative">
          {children}
        </main>
      </div>
    </div>
  );
};

export default Layout;
