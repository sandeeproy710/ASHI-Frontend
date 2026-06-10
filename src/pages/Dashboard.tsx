import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import MapComponent from '../components/Map';
import type { Bus, Route } from '../types';
import { Search, Navigation, RefreshCw, Clock } from 'lucide-react';

const Dashboard: React.FC = () => {
  const { socket } = useSocket();
  const [buses, setBuses] = useState<Bus[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBus, setSelectedBus] = useState<Bus | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch initial data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [busesRes, routesRes] = await Promise.all([
        axios.get('/buses'),
        axios.get('/routes'),
      ]);
      setBuses(busesRes.data);
      setRoutes(routesRes.data);
      setError(null);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setError('Could not fetch data. Make sure the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Listen for real-time WebSocket updates
  useEffect(() => {
    if (!socket) return;

    // Listen for live GPS updates from ESP32
    socket.on('gps-update', (updatedBusPayload: any) => {
      setBuses((prevBuses) => {
        const index = prevBuses.findIndex((b) => b._id === updatedBusPayload.busId);
        if (index === -1) {
          // If the bus isn't in the list, refresh list
          return prevBuses;
        }

        const updatedBuses = [...prevBuses];
        const oldBus = updatedBuses[index];

        updatedBuses[index] = {
          ...oldBus,
          status: updatedBusPayload.status,
          speed: updatedBusPayload.speed,
          lastLatitude: updatedBusPayload.latitude,
          lastLongitude: updatedBusPayload.longitude,
          lastUpdated: updatedBusPayload.lastUpdated,
        };

        // If this bus is currently selected, update the selection details
        if (selectedBus && selectedBus._id === updatedBusPayload.busId) {
          setSelectedBus(updatedBuses[index]);
        }

        return updatedBuses;
      });
    });

    // Listen for offline notifications from background worker
    socket.on('bus-offline', (offlinePayload: any) => {
      setBuses((prevBuses) => {
        const index = prevBuses.findIndex((b) => b._id === offlinePayload.busId);
        if (index === -1) return prevBuses;

        const updatedBuses = [...prevBuses];
        const oldBus = updatedBuses[index];

        updatedBuses[index] = {
          ...oldBus,
          status: 'offline',
          speed: 0,
          lastLatitude: offlinePayload.lastLatitude,
          lastLongitude: offlinePayload.lastLongitude,
          lastUpdated: offlinePayload.lastUpdated,
        };

        if (selectedBus && selectedBus._id === offlinePayload.busId) {
          setSelectedBus(updatedBuses[index]);
        }

        return updatedBuses;
      });
    });

    return () => {
      socket.off('gps-update');
      socket.off('bus-offline');
    };
  }, [socket, selectedBus]);

  // Filtered buses based on search query (by bus number or route name)
  const filteredBuses = buses.filter((bus) => {
    const busNum = bus.busNumber.toLowerCase();
    const routeName = bus.routeId?.routeName.toLowerCase() || '';
    const query = searchQuery.toLowerCase();
    return busNum.includes(query) || routeName.includes(query);
  });

  const selectBus = (bus: Bus) => {
    setSelectedBus(bus);
    setSelectedRoute(bus.routeId); // Automatically display route paths
  };

  const getStatusColor = (status: 'running' | 'delayed' | 'offline') => {
    switch (status) {
      case 'running': return 'bg-green-500';
      case 'delayed': return 'bg-amber-500';
      case 'offline': return 'bg-slate-400 dark:bg-slate-600';
    }
  };

  const calculateETA = (bus: Bus) => {
    if (bus.status === 'offline') return 'N/A (Offline)';
    if (bus.speed === 0) return 'Stationary';
    
    // Simulate an ETA calculation based on speed
    const baseMinutes = bus.status === 'delayed' ? 25 : 12;
    return `${baseMinutes} mins`;
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      {/* Sidebar Panel */}
      <div className="w-full md:w-96 flex flex-col border-r border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 z-10 shrink-0">
        {/* Search */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-700">
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Search className="h-4.5 w-4.5" />
            </span>
            <input
              type="text"
              placeholder="Search by Bus # or Route..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
        </div>

        {/* Bus List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Active Fleet ({filteredBuses.length})
            </h3>
            <button 
              onClick={fetchData}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-lg transition"
              title="Refresh Fleet Data"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-500">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent mx-auto mb-3"></div>
              <p className="text-sm font-medium">Loading fleet data...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4 text-xs font-semibold text-red-600 dark:text-red-400 text-center">
              {error}
            </div>
          ) : filteredBuses.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              No matching buses found
            </div>
          ) : (
            filteredBuses.map((bus) => (
              <div
                key={bus._id}
                onClick={() => selectBus(bus)}
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                  selectedBus?._id === bus._id
                    ? 'border-brand-500 bg-brand-500/5 dark:bg-brand-500/10 shadow-sm'
                    : 'border-slate-100 dark:border-slate-700 hover:border-slate-200 dark:hover:border-slate-600 hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className={`mt-1 h-3 w-3 rounded-full shrink-0 ${getStatusColor(bus.status)} relative`}>
                  {bus.status === 'running' && (
                    <span className="absolute -inset-0.5 rounded-full bg-green-400 opacity-75 animate-ping"></span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-800 dark:text-slate-200">{bus.busNumber}</span>
                    <span className="text-[10px] text-slate-400 capitalize">{bus.status}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {bus.routeId?.routeName || 'No assigned route'}
                  </p>
                  
                  {bus.lastLatitude && bus.lastLongitude && (
                    <div className="flex items-center gap-1 mt-2 text-[10px] text-brand-600 dark:text-brand-400 font-medium">
                      <Navigation className="h-3 w-3 rotate-45" />
                      <span>Tracking active</span>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Selected Bus Info Card Overlay (Bottom of Sidebar on desktop, or popup) */}
        {selectedBus && (
          <div className="border-t border-slate-200 dark:border-slate-700 p-5 bg-slate-50/50 dark:bg-slate-800/50 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Selected Vehicle</span>
                <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100">{selectedBus.busNumber}</h4>
              </div>
              <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-white ${getStatusColor(selectedBus.status)}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse"></span>
                <span className="capitalize">{selectedBus.status}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl">
                <span className="text-slate-400 font-medium block mb-1">Route Name</span>
                <span className="font-bold truncate text-slate-800 dark:text-slate-200 block">{selectedBus.routeId?.routeName || 'N/A'}</span>
              </div>
              <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl">
                <span className="text-slate-400 font-medium block mb-1">Driver Name</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 block">{selectedBus.driverName}</span>
              </div>
              <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl">
                <span className="text-slate-400 font-medium block mb-1">Speed</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 block">{selectedBus.speed} km/h</span>
              </div>
              <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl">
                <span className="text-slate-400 font-medium block mb-1">ETA</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 block flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-brand-500" />
                  {calculateETA(selectedBus)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-100 dark:border-slate-700/50 pt-3">
              <span>Current Lat/Lng: {selectedBus.lastLatitude?.toFixed(4)}, {selectedBus.lastLongitude?.toFixed(4)}</span>
              <span>Updated: {selectedBus.lastUpdated ? new Date(selectedBus.lastUpdated).toLocaleTimeString() : 'N/A'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Map Section */}
      <div className="flex-1 h-full z-0">
        <MapComponent
          buses={buses}
          selectedBus={selectedBus}
          routes={routes}
          selectedRoute={selectedRoute}
        />
      </div>
    </div>
  );
};

export default Dashboard;
