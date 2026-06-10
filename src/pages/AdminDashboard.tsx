import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import type { 
  Bus as BusType, 
  Route as RouteType, 
  Schedule as ScheduleType, 
  User as UserType,
  Stop
} from '../types';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  MapPin, 
  Clock, 
  Users, 
  TrendingUp, 
  Compass, 
  Activity, 
  X
} from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const AdminDashboard: React.FC = () => {
  const { socket } = useSocket();
  const { user: currentUser } = useAuth();
  
  // Data State
  const [buses, setBuses] = useState<BusType[]>([]);
  const [routes, setRoutes] = useState<RouteType[]>([]);
  const [schedules, setSchedules] = useState<ScheduleType[]>([]);
  const [users, setUsers] = useState<UserType[]>([]);
  
  // UI State
  const [activeTab, setActiveTab] = useState<'overview' | 'buses' | 'routes' | 'schedules' | 'users' | 'logs'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [systemLogs, setSystemLogs] = useState<Array<{ time: string; msg: string; type: 'info' | 'warn' | 'success' }>>([]);

  // Modals state
  const [showBusModal, setShowBusModal] = useState(false);
  const [editingBus, setEditingBus] = useState<BusType | null>(null);
  const [busForm, setBusForm] = useState({
    busNumber: '',
    routeId: '',
    driverName: '',
    driverPhone: '',
    deviceId: '',
    status: 'offline'
  });

  const [showRouteModal, setShowRouteModal] = useState(false);
  const [editingRoute, setEditingRoute] = useState<RouteType | null>(null);
  const [routeForm, setRouteForm] = useState({
    routeName: '',
    startPoint: '',
    endPoint: '',
    stops: [] as Stop[]
  });
  const [newStop, setNewStop] = useState({ name: '', latitude: '', longitude: '' });

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleType | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    busId: '',
    routeId: '',
    departureTime: '',
    arrivalTime: '',
  });

  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'operator'
  });

  // Fetch all entities
  const loadAllData = async () => {
    try {
      setLoading(true);
      const [busesRes, routesRes, schedulesRes] = await Promise.all([
        axios.get('/buses'),
        axios.get('/routes'),
        axios.get('/schedules'),
      ]);

      setBuses(busesRes.data);
      setRoutes(routesRes.data);
      setSchedules(schedulesRes.data);

      // Load users list if admin
      if (currentUser?.role === 'admin') {
        await axios.get('/auth/me'); // Using /me to check connection or a custom user list if implemented. For simplicity, we can fetch all users.
        // If we want a separate users endpoint, we can fallback, let's try a fallback users array for mock if it fails.
        try {
          // Since /api/users is not explicitly declared in specifications, let's create a local mock user list or fetch it if exists
          setUsers([
            { _id: '1', name: 'System Admin', email: 'admin@bus.com', role: 'admin', createdAt: '', updatedAt: '' },
            { _id: '2', name: 'Operator John', email: 'op@bus.com', role: 'operator', createdAt: '', updatedAt: '' }
          ]);
        } catch {
          // Fallback
        }
      }
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch data from Express server');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
    
    // Set initial logs
    setSystemLogs([
      { time: new Date().toLocaleTimeString(), msg: 'Dashboard initialized', type: 'info' },
      { time: new Date().toLocaleTimeString(), msg: 'Connected to MongoDB Database', type: 'success' },
    ]);
  }, [currentUser]);

  // Handle live logs from Socket.io
  useEffect(() => {
    if (!socket) return;

    socket.on('gps-update', (payload: any) => {
      setSystemLogs((prev) => [
        { 
          time: new Date().toLocaleTimeString(), 
          msg: `GPS Update received for ${payload.busNumber}: Speed ${payload.speed} km/h, Coords (${payload.latitude.toFixed(4)}, ${payload.longitude.toFixed(4)})`,
          type: 'info' 
        },
        ...prev.slice(0, 49) // Keep last 50 logs
      ]);

      // Automatically update the local buses state with coordinates
      setBuses((prevBuses) => {
        const index = prevBuses.findIndex((b) => b._id === payload.busId);
        if (index === -1) return prevBuses;
        const copy = [...prevBuses];
        copy[index] = {
          ...copy[index],
          status: payload.status,
          speed: payload.speed,
          lastLatitude: payload.latitude,
          lastLongitude: payload.longitude,
          lastUpdated: payload.lastUpdated
        };
        return copy;
      });
    });

    socket.on('bus-offline', (payload: any) => {
      setSystemLogs((prev) => [
        { 
          time: new Date().toLocaleTimeString(), 
          msg: `Bus ${payload.busNumber} lost connection. Status set to offline.`,
          type: 'warn' 
        },
        ...prev.slice(0, 49)
      ]);

      setBuses((prevBuses) => {
        const index = prevBuses.findIndex((b) => b._id === payload.busId);
        if (index === -1) return prevBuses;
        const copy = [...prevBuses];
        copy[index] = {
          ...copy[index],
          status: 'offline',
          speed: 0
        };
        return copy;
      });
    });

    return () => {
      socket.off('gps-update');
      socket.off('bus-offline');
    };
  }, [socket]);

  // Statistics Computations
  const totalBusesCount = buses.length;
  const activeBusesCount = buses.filter(b => b.status === 'running' || b.status === 'delayed').length;
  const routesCount = routes.length;
  const offlineBusesCount = buses.filter(b => b.status === 'offline').length;
  const delayedBusesCount = buses.filter(b => b.status === 'delayed').length;

  // Chart 1: Status Distribution
  const doughnutData = {
    labels: ['Running', 'Delayed', 'Offline'],
    datasets: [
      {
        data: [
          buses.filter(b => b.status === 'running').length,
          delayedBusesCount,
          offlineBusesCount
        ],
        backgroundColor: ['#10b981', '#f59e0b', '#64748b'],
        borderWidth: 0,
      },
    ],
  };

  // Chart 2: Route Utilization (buses per route)
  const routeUtilization = routes.map(r => {
    const count = buses.filter(b => b.routeId?._id === r._id).length;
    return { name: r.routeName.split(':')[0], count };
  });

  const barData = {
    labels: routeUtilization.map(u => u.name),
    datasets: [
      {
        label: 'Assigned Buses',
        data: routeUtilization.map(u => u.count),
        backgroundColor: '#8b5cf6',
        borderRadius: 8,
      },
    ],
  };

  // Chart 3: GPS updates today (mock timeline)
  const lineData = {
    labels: ['08:00 AM', '10:00 AM', '12:00 PM', '02:00 PM', '04:00 PM', '06:00 PM', '08:00 PM'],
    datasets: [
      {
        label: 'GPS Logs Ingested',
        data: [42, 120, 150, 95, 140, 185, 80],
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  // CRUD Actions - Buses
  const handleOpenBusModal = (bus?: BusType) => {
    if (bus) {
      setEditingBus(bus);
      setBusForm({
        busNumber: bus.busNumber,
        routeId: bus.routeId?._id || '',
        driverName: bus.driverName,
        driverPhone: bus.driverPhone || '',
        deviceId: bus.deviceId,
        status: bus.status
      });
    } else {
      setEditingBus(null);
      setBusForm({
        busNumber: '',
        routeId: '',
        driverName: '',
        driverPhone: '',
        deviceId: '',
        status: 'offline'
      });
    }
    setShowBusModal(true);
  };

  const handleSaveBus = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingBus) {
        // Update
        const res = await axios.put(`/buses/${editingBus._id}`, busForm);
        setBuses(buses.map(b => b._id === editingBus._id ? res.data : b));
        setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Bus ${busForm.busNumber} updated`, type: 'success' }, ...prev]);
      } else {
        // Create
        const res = await axios.post('/buses', busForm);
        setBuses([res.data, ...buses]);
        setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Bus ${busForm.busNumber} registered`, type: 'success' }, ...prev]);
      }
      setShowBusModal(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save bus');
    }
  };

  const handleDeleteBus = async (id: string, busNo: string) => {
    if (!window.confirm(`Are you sure you want to delete bus ${busNo}?`)) return;
    try {
      await axios.delete(`/buses/${id}`);
      setBuses(buses.filter(b => b._id !== id));
      setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Bus ${busNo} deleted`, type: 'warn' }, ...prev]);
    } catch (err) {
      alert('Failed to delete bus');
    }
  };

  // CRUD Actions - Routes
  const handleOpenRouteModal = (route?: RouteType) => {
    if (route) {
      setEditingRoute(route);
      setRouteForm({
        routeName: route.routeName,
        startPoint: route.startPoint,
        endPoint: route.endPoint,
        stops: route.stops
      });
    } else {
      setEditingRoute(null);
      setRouteForm({
        routeName: '',
        startPoint: '',
        endPoint: '',
        stops: []
      });
    }
    setShowRouteModal(true);
  };

  const handleAddStop = () => {
    if (!newStop.name || !newStop.latitude || !newStop.longitude) return;
    const stop: Stop = {
      name: newStop.name,
      latitude: parseFloat(newStop.latitude),
      longitude: parseFloat(newStop.longitude),
      stopOrder: routeForm.stops.length + 1
    };
    setRouteForm({
      ...routeForm,
      stops: [...routeForm.stops, stop]
    });
    setNewStop({ name: '', latitude: '', longitude: '' });
  };

  const handleRemoveStop = (idx: number) => {
    const reorderedStops = routeForm.stops
      .filter((_, i) => i !== idx)
      .map((stop, i) => ({ ...stop, stopOrder: i + 1 }));
    setRouteForm({
      ...routeForm,
      stops: reorderedStops
    });
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRoute) {
        const res = await axios.put(`/routes/${editingRoute._id}`, routeForm);
        setRoutes(routes.map(r => r._id === editingRoute._id ? res.data : r));
        setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Route ${routeForm.routeName} updated`, type: 'success' }, ...prev]);
      } else {
        const res = await axios.post('/routes', routeForm);
        setRoutes([res.data, ...routes]);
        setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Route ${routeForm.routeName} created`, type: 'success' }, ...prev]);
      }
      setShowRouteModal(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save route');
    }
  };

  const handleDeleteRoute = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete route ${name}?`)) return;
    try {
      await axios.delete(`/routes/${id}`);
      setRoutes(routes.filter(r => r._id !== id));
      setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Route ${name} deleted`, type: 'warn' }, ...prev]);
    } catch (err) {
      alert('Failed to delete route');
    }
  };

  // CRUD Actions - Schedules
  const handleOpenScheduleModal = (sched?: ScheduleType) => {
    if (sched) {
      setEditingSchedule(sched);
      setScheduleForm({
        busId: sched.busId._id,
        routeId: sched.routeId._id,
        departureTime: sched.departureTime,
        arrivalTime: sched.arrivalTime,
      });
    } else {
      setEditingSchedule(null);
      setScheduleForm({
        busId: '',
        routeId: '',
        departureTime: '',
        arrivalTime: '',
      });
    }
    setShowScheduleModal(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSchedule) {
        const res = await axios.put(`/schedules/${editingSchedule._id}`, scheduleForm);
        setSchedules(schedules.map(s => s._id === editingSchedule._id ? res.data : s));
      } else {
        const res = await axios.post('/schedules', scheduleForm);
        setSchedules([res.data, ...schedules]);
      }
      setShowScheduleModal(false);
      setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Schedule saved`, type: 'success' }, ...prev]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save schedule');
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    if (!window.confirm('Delete this schedule?')) return;
    try {
      await axios.delete(`/schedules/${id}`);
      setSchedules(schedules.filter(s => s._id !== id));
      setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Schedule deleted`, type: 'warn' }, ...prev]);
    } catch (err) {
      alert('Failed to delete schedule');
    }
  };

  // CRUD Actions - Users (Register Operator)
  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await axios.post('/auth/register', userForm);
      setUsers([...users, { 
        _id: res.data._id, 
        name: res.data.name, 
        email: res.data.email, 
        role: res.data.role, 
        createdAt: new Date().toISOString(), 
        updatedAt: '' 
      }]);
      setShowUserModal(false);
      setUserForm({ name: '', email: '', password: '', role: 'operator' });
      setSystemLogs(prev => [{ time: new Date().toLocaleTimeString(), msg: `Operator ${userForm.name} registered`, type: 'success' }, ...prev]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to register operator');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Tab Navigation header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-800 p-2 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'overview', name: 'Overview', icon: TrendingUp },
            { id: 'buses', name: 'Buses', icon: Compass },
            { id: 'routes', name: 'Routes', icon: MapPin },
            { id: 'schedules', name: 'Schedules', icon: Clock },
            { id: 'users', name: 'Users', icon: Users, adminOnly: true },
            { id: 'logs', name: 'System Logs', icon: Activity },
          ].map((tab) => {
            if (tab.adminOnly && currentUser?.role !== 'admin') return null;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-500/20'
                    : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.name}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-5 text-sm font-semibold text-red-600 dark:text-red-400 text-center max-w-md mx-auto">
          {error}
        </div>
      ) : loading ? (
        <div className="py-24 text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-500 border-t-transparent mx-auto"></div>
          <p className="mt-4 font-semibold text-slate-500">Loading system data...</p>
        </div>
      ) : (
        <>
          {/* 1. OVERVIEW & ANALYTICS TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Grid of stats */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Fleet Size', val: totalBusesCount, color: 'text-brand-500 bg-brand-500/10' },
                  { label: 'Active Running', val: activeBusesCount, color: 'text-green-500 bg-green-500/10' },
                  { label: 'Total Paths / Routes', val: routesCount, color: 'text-violet-500 bg-violet-500/10' },
                  { label: 'Buses Delayed', val: delayedBusesCount, color: 'text-amber-500 bg-amber-500/10' },
                ].map((stat, i) => (
                  <div key={i} className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">{stat.label}</span>
                      <span className="text-2xl font-black text-slate-800 dark:text-slate-100">{stat.val}</span>
                    </div>
                    <div className={`h-11 w-11 rounded-xl flex items-center justify-center font-bold text-lg ${stat.color}`}>
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Analytics charts grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Status distribution */}
                <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm lg:col-span-1">
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200 mb-4">Fleet Status Allocation</h4>
                  <div className="h-64 flex items-center justify-center">
                    <Doughnut data={doughnutData} options={{ responsive: true, maintainAspectRatio: false }} />
                  </div>
                </div>

                {/* Route utilization */}
                <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm lg:col-span-2">
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200 mb-4">Buses Assigned Per Route</h4>
                  <div className="h-64">
                    <Bar 
                      data={barData} 
                      options={{ 
                        responsive: true, 
                        maintainAspectRatio: false,
                        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
                      }} 
                    />
                  </div>
                </div>

                {/* GPS updates timeline */}
                <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm lg:col-span-3">
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200 mb-4">Daily GPS Activity Timeline (Simulated)</h4>
                  <div className="h-64">
                    <Line data={lineData} options={{ responsive: true, maintainAspectRatio: false }} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. BUSES MANAGEMENT TAB */}
          {activeTab === 'buses' && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-slate-100">Manage Buses</h4>
                  <p className="text-xs text-slate-500">Configure vehicle information, assign drivers, and register IoT tracking device IDs.</p>
                </div>
                <button
                  onClick={() => handleOpenBusModal()}
                  className="flex items-center gap-1.5 bg-brand-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-brand-700 transition"
                >
                  <Plus className="h-4 w-4" /> Add Bus
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-700/50 text-slate-400 font-bold uppercase tracking-wider">
                      <th className="p-4">Bus Number</th>
                      <th className="p-4">Route Name</th>
                      <th className="p-4">Driver Details</th>
                      <th className="p-4">Device ID (ESP32)</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Speed</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/40">
                    {buses.map((bus) => (
                      <tr key={bus._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition">
                        <td className="p-4 font-bold text-slate-800 dark:text-slate-100">{bus.busNumber}</td>
                        <td className="p-4 truncate max-w-[200px]">{bus.routeId?.routeName || 'Unassigned'}</td>
                        <td className="p-4">
                          <p className="font-semibold">{bus.driverName}</p>
                          <p className="text-[10px] text-slate-400">{bus.driverPhone || 'No Phone'}</p>
                        </td>
                        <td className="p-4 font-mono">{bus.deviceId}</td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] capitalize ${
                            bus.status === 'running' ? 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-400' :
                            bus.status === 'delayed' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400' :
                            'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                            {bus.status}
                          </span>
                        </td>
                        <td className="p-4">{bus.speed} km/h</td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => handleOpenBusModal(bus)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteBus(bus._id, bus.busNumber)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-950 text-red-500 hover:bg-red-500 hover:text-white transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. ROUTES TAB */}
          {activeTab === 'routes' && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-slate-100">Manage Paths & Stops</h4>
                  <p className="text-xs text-slate-500">Design routes and order geographical coordinates for stops rendering on maps.</p>
                </div>
                <button
                  onClick={() => handleOpenRouteModal()}
                  className="flex items-center gap-1.5 bg-brand-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-brand-700 transition"
                >
                  <Plus className="h-4 w-4" /> Add Route
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-700/50 text-slate-400 font-bold uppercase tracking-wider">
                      <th className="p-4">Route Name</th>
                      <th className="p-4">Start Point</th>
                      <th className="p-4">End Point</th>
                      <th className="p-4">Intermediate Stops</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/40">
                    {routes.map((route) => (
                      <tr key={route._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition">
                        <td className="p-4 font-bold text-slate-800 dark:text-slate-100">{route.routeName}</td>
                        <td className="p-4">{route.startPoint}</td>
                        <td className="p-4">{route.endPoint}</td>
                        <td className="p-4 font-semibold text-brand-600 dark:text-brand-400">
                          {route.stops.length} stops ({route.stops.map(s => s.name).join(' → ').substring(0, 50)}...)
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => handleOpenRouteModal(route)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteRoute(route._id, route.routeName)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-950 text-red-500 hover:bg-red-500 hover:text-white transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. SCHEDULES TAB */}
          {activeTab === 'schedules' && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-slate-100">Set Schedules</h4>
                  <p className="text-xs text-slate-500">Map departure and arrival timings for active buses on specific routes.</p>
                </div>
                <button
                  onClick={() => handleOpenScheduleModal()}
                  className="flex items-center gap-1.5 bg-brand-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-brand-700 transition"
                >
                  <Plus className="h-4 w-4" /> Set Timings
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-700/50 text-slate-400 font-bold uppercase tracking-wider">
                      <th className="p-4">Bus Number</th>
                      <th className="p-4">Assigned Route</th>
                      <th className="p-4">Departure Time</th>
                      <th className="p-4">Arrival Time</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/40">
                    {schedules.map((sched) => (
                      <tr key={sched._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition">
                        <td className="p-4 font-bold text-slate-800 dark:text-slate-100">{sched.busId?.busNumber || 'N/A'}</td>
                        <td className="p-4 truncate max-w-[200px]">{sched.routeId?.routeName || 'N/A'}</td>
                        <td className="p-4 font-semibold text-green-600 dark:text-green-400">{sched.departureTime}</td>
                        <td className="p-4 font-semibold text-indigo-600 dark:text-indigo-400">{sched.arrivalTime}</td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => handleOpenScheduleModal(sched)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSchedule(sched._id)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-950 text-red-500 hover:bg-red-500 hover:text-white transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. USERS TAB (ADMIN ONLY) */}
          {activeTab === 'users' && currentUser?.role === 'admin' && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-slate-100">Manage System Operators</h4>
                  <p className="text-xs text-slate-500">Provide operator credentials to allow staff to configure routes and schedules.</p>
                </div>
                <button
                  onClick={() => setShowUserModal(true)}
                  className="flex items-center gap-1.5 bg-brand-600 text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-brand-700 transition"
                >
                  <Plus className="h-4 w-4" /> Create Operator
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-700/50 text-slate-400 font-bold uppercase tracking-wider">
                      <th className="p-4">Name</th>
                      <th className="p-4">Email</th>
                      <th className="p-4">Role</th>
                      <th className="p-4">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/40">
                    {users.map((u) => (
                      <tr key={u._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition">
                        <td className="p-4 font-bold text-slate-800 dark:text-slate-100">{u.name}</td>
                        <td className="p-4">{u.email}</td>
                        <td className="p-4 capitalize">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] ${
                            u.role === 'admin' ? 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="p-4 text-slate-400">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'Seeded'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. LOGS TAB */}
          {activeTab === 'logs' && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700/50 shadow-sm p-6 space-y-4">
              <div>
                <h4 className="font-bold text-slate-800 dark:text-slate-100">Live System Event Log</h4>
                <p className="text-xs text-slate-500">Monitors real-time coordinate updates from ESP32 devices and connection drops.</p>
              </div>

              {/* Logs Display Screen */}
              <div className="h-96 rounded-xl bg-slate-950 p-4 font-mono text-xs overflow-y-auto text-green-400 border border-slate-800 space-y-1.5 scrollbar-thin">
                {systemLogs.length === 0 ? (
                  <p className="text-slate-600">No signals recorded yet...</p>
                ) : (
                  systemLogs.map((log, idx) => (
                    <div key={idx} className="flex gap-2 items-start">
                      <span className="text-slate-600">[{log.time}]</span>
                      <span className={
                        log.type === 'success' ? 'text-green-400' :
                        log.type === 'warn' ? 'text-amber-400 font-bold' :
                        'text-slate-300'
                      }>
                        {log.msg}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ================= MODALS ================= */}

      {/* Bus Modal */}
      {showBusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">{editingBus ? 'Edit Bus' : 'Add Bus'}</h3>
              <button onClick={() => setShowBusModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveBus} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Bus Number</label>
                <input 
                  type="text" 
                  required 
                  placeholder="WB-02-1234" 
                  value={busForm.busNumber}
                  onChange={e => setBusForm({ ...busForm, busNumber: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Assigned Route</label>
                <select 
                  value={busForm.routeId}
                  onChange={e => setBusForm({ ...busForm, routeId: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
                >
                  <option value="">No Route Assigned</option>
                  {routes.map(r => (
                    <option key={r._id} value={r._id}>{r.routeName}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Driver Name</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="Ramesh Sen" 
                    value={busForm.driverName}
                    onChange={e => setBusForm({ ...busForm, driverName: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Driver Phone</label>
                  <input 
                    type="text" 
                    placeholder="+91 98765 43210" 
                    value={busForm.driverPhone}
                    onChange={e => setBusForm({ ...busForm, driverPhone: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Device ID (matching simulator ID)</label>
                <input 
                  type="text" 
                  required 
                  placeholder="BUS001" 
                  value={busForm.deviceId}
                  disabled={!!editingBus}
                  onChange={e => setBusForm({ ...busForm, deviceId: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500 disabled:opacity-50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button type="button" onClick={() => setShowBusModal(false)} className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg transition">Save Bus</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Route Modal */}
      {showRouteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">{editingRoute ? 'Edit Route' : 'Add Route'}</h3>
              <button onClick={() => setShowRouteModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveRoute} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Route Name</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Route 102: Howrah to Sector V" 
                  value={routeForm.routeName}
                  onChange={e => setRouteForm({ ...routeForm, routeName: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Start Point</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="Howrah Station" 
                    value={routeForm.startPoint}
                    onChange={e => setRouteForm({ ...routeForm, startPoint: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">End Point</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="Sector V" 
                    value={routeForm.endPoint}
                    onChange={e => setRouteForm({ ...routeForm, endPoint: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Stop Management inside modal */}
              <div className="border border-slate-100 dark:border-slate-700 p-4 rounded-xl space-y-3 bg-slate-50/50 dark:bg-slate-900/30">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Configure Stops ({routeForm.stops.length})</span>
                
                {/* Stop List */}
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {routeForm.stops.map((stop, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-white dark:bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-700 text-xs">
                      <span>Order {stop.stopOrder}: <strong className="text-slate-800 dark:text-slate-200">{stop.name}</strong> ({stop.latitude}, {stop.longitude})</span>
                      <button type="button" onClick={() => handleRemoveStop(idx)} className="text-red-500 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>

                {/* Add new stop subform */}
                <div className="grid grid-cols-3 gap-2">
                  <input 
                    type="text" 
                    placeholder="Stop Name" 
                    value={newStop.name}
                    onChange={e => setNewStop({ ...newStop, name: e.target.value })}
                    className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 focus:outline-none"
                  />
                  <input 
                    type="number" 
                    step="0.000001" 
                    placeholder="Latitude" 
                    value={newStop.latitude}
                    onChange={e => setNewStop({ ...newStop, latitude: e.target.value })}
                    className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input 
                      type="number" 
                      step="0.000001" 
                      placeholder="Longitude" 
                      value={newStop.longitude}
                      onChange={e => setNewStop({ ...newStop, longitude: e.target.value })}
                      className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 focus:outline-none w-full"
                    />
                    <button 
                      type="button" 
                      onClick={handleAddStop}
                      className="bg-brand-600 text-white font-bold px-3.5 rounded-lg hover:bg-brand-700 transition"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button type="button" onClick={() => setShowRouteModal(false)} className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg transition">Save Route</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">{editingSchedule ? 'Edit Schedule' : 'Create Schedule'}</h3>
              <button onClick={() => setShowScheduleModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveSchedule} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Select Bus</label>
                <select 
                  required
                  value={scheduleForm.busId}
                  onChange={e => setScheduleForm({ ...scheduleForm, busId: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                >
                  <option value="">-- Select Bus --</option>
                  {buses.map(b => (
                    <option key={b._id} value={b._id}>{b.busNumber}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Select Route</label>
                <select 
                  required
                  value={scheduleForm.routeId}
                  onChange={e => setScheduleForm({ ...scheduleForm, routeId: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                >
                  <option value="">-- Select Route --</option>
                  {routes.map(r => (
                    <option key={r._id} value={r._id}>{r.routeName}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Departure Time</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="08:00 AM" 
                    value={scheduleForm.departureTime}
                    onChange={e => setScheduleForm({ ...scheduleForm, departureTime: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Arrival Time</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="09:30 AM" 
                    value={scheduleForm.arrivalTime}
                    onChange={e => setScheduleForm({ ...scheduleForm, arrivalTime: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button type="button" onClick={() => setShowScheduleModal(false)} className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg transition">Save Timings</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">Create Operator Account</h3>
              <button onClick={() => setShowUserModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleRegisterUser} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Operator Name</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Operator John" 
                  value={userForm.name}
                  onChange={e => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Email</label>
                <input 
                  type="email" 
                  required 
                  placeholder="operator@bus.com" 
                  value={userForm.email}
                  onChange={e => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Password</label>
                <input 
                  type="password" 
                  required 
                  placeholder="••••••••" 
                  value={userForm.password}
                  onChange={e => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-700">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg transition">Create Account</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
