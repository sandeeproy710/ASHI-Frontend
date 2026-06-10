import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Bus, GPSLog } from '../types';
import { Play, Pause, FastForward, Calendar } from 'lucide-react';

// Kolkata center
const DEFAULT_CENTER: [number, number] = [22.5726, 88.3639];

// Change Map view helper
const ChangeMapView: React.FC<{ center: [number, number] }> = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
};

// Custom historical bus icon
const getHistoryIcon = (busNumber: string) => {
  return L.divIcon({
    html: `
      <div class="relative flex flex-col items-center">
        <div class="flex items-center justify-center w-9 h-9 rounded-full bg-brand-600 text-white border-2 border-white shadow-xl">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="15" rx="2" />
            <path d="M4 11h16M8 15h.01M16 15h.01M6 19v2M18 19v2" />
          </svg>
        </div>
        <span class="mt-1 px-1.5 py-0.5 text-[8px] font-bold bg-slate-900/90 text-white rounded border border-slate-700 shadow-sm whitespace-nowrap">
          ${busNumber} (Playback)
        </span>
      </div>
    `,
    className: 'custom-history-marker',
    iconSize: [36, 52],
    iconAnchor: [18, 36]
  });
};

// Stop coordinate marker
const getStopDot = () => {
  return L.divIcon({
    html: `<div class="h-2 w-2 rounded-full bg-slate-400 border border-white"></div>`,
    className: 'custom-stop-dot',
    iconSize: [8, 8],
    iconAnchor: [4, 4]
  });
};

const HistoryPlayback: React.FC = () => {
  const [buses, setBuses] = useState<Bus[]>([]);
  const [selectedBusId, setSelectedBusId] = useState<string>('');
  
  // Date range filters
  const [fromDate, setFromDate] = useState<string>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today.toISOString().slice(0, 16);
  });
  const [toDate, setToDate] = useState<string>(() => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return today.toISOString().slice(0, 16);
  });

  // Playback state
  const [logs, setLogs] = useState<GPSLog[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1); // multipliers: 1, 2, 5, 10
  
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const playbackTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch buses on mount
  useEffect(() => {
    const fetchBuses = async () => {
      try {
        const res = await axios.get('/buses');
        setBuses(res.data);
        if (res.data.length > 0) {
          setSelectedBusId(res.data[0]._id);
        }
      } catch (err) {
        console.error('Failed to load buses for playback', err);
      }
    };
    fetchBuses();
  }, []);

  // Fetch History Logs
  const handleFetchHistory = async () => {
    if (!selectedBusId) return;
    setLoading(true);
    setError(null);
    setIsPlaying(false);
    setCurrentIndex(0);

    try {
      const res = await axios.get(`/buses/${selectedBusId}/history`, {
        params: {
          from: new Date(fromDate).toISOString(),
          to: new Date(toDate).toISOString(),
          limit: 1000 // support large track lists
        }
      });

      const fetchedLogs = res.data.logs;
      setLogs(fetchedLogs);
      
      if (fetchedLogs.length === 0) {
        setError('No GPS history found for the selected time range.');
      }
    } catch (err) {
      console.error(err);
      setError('Error retrieving history from the server.');
    } finally {
      setLoading(false);
    }
  };

  // Playback timer ticker loop
  useEffect(() => {
    if (isPlaying && logs.length > 0) {
      const interval = 1000 / playbackSpeed;
      playbackTimer.current = setInterval(() => {
        setCurrentIndex((prevIdx) => {
          if (prevIdx >= logs.length - 1) {
            setIsPlaying(false);
            if (playbackTimer.current) clearInterval(playbackTimer.current);
            return prevIdx;
          }
          return prevIdx + 1;
        });
      }, interval);
    } else {
      if (playbackTimer.current) {
        clearInterval(playbackTimer.current);
      }
    }

    return () => {
      if (playbackTimer.current) clearInterval(playbackTimer.current);
    };
  }, [isPlaying, logs, playbackSpeed]);

  const togglePlay = () => {
    if (currentIndex >= logs.length - 1) {
      setCurrentIndex(0); // replay from start
    }
    setIsPlaying(!isPlaying);
  };

  const handleSpeedChange = () => {
    const speeds = [1, 2, 5, 10];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    setPlaybackSpeed(speeds[nextIdx]);
  };

  // Coordinates formatting
  const polylineCoords: [number, number][] = logs.map(l => [l.latitude, l.longitude]);
  const activeLog = logs[currentIndex];
  const activeCenter: [number, number] = activeLog 
    ? [activeLog.latitude, activeLog.longitude]
    : DEFAULT_CENTER;

  const activeBus = buses.find(b => b._id === selectedBusId);

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-4rem)] overflow-hidden">
      {/* Control panel */}
      <div className="w-full lg:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 flex flex-col shrink-0 overflow-y-auto">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
          <Calendar className="h-5 w-5 text-brand-500" />
          History Query
        </h3>
        <p className="text-xs text-slate-500 mb-5">Select a vehicle and timeline window to trace and replay its path.</p>

        <div className="space-y-4">
          {/* Select Bus */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Select Vehicle</label>
            <select
              value={selectedBusId}
              onChange={(e) => setSelectedBusId(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
            >
              <option value="">-- Choose Bus --</option>
              {buses.map(b => (
                <option key={b._id} value={b._id}>{b.busNumber} ({b.driverName})</option>
              ))}
            </select>
          </div>

          {/* Start date */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Start Timestamp</label>
            <input
              type="datetime-local"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* End date */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">End Timestamp</label>
            <input
              type="datetime-local"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <button
            onClick={handleFetchHistory}
            disabled={loading || !selectedBusId}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 px-4 text-xs font-semibold text-white hover:bg-brand-700 transition disabled:opacity-50"
          >
            {loading ? 'Fetching coordinates...' : 'Fetch History Path'}
          </button>
        </div>

        {error && (
          <div className="mt-5 rounded-xl bg-red-500/10 border border-red-500/20 p-4 text-xs text-red-600 dark:text-red-400 font-semibold text-center">
            {error}
          </div>
        )}

        {/* Playback Controls card */}
        {logs.length > 0 && (
          <div className="mt-8 border-t border-slate-100 dark:border-slate-700/60 pt-6 space-y-5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Playback Controller</span>
            
            {/* Play bar status info */}
            <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-100 dark:border-slate-700/40 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Time:</span>
                <span className="font-bold">{activeLog ? new Date(activeLog.timestamp).toLocaleTimeString() : 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Speed:</span>
                <span className="font-bold text-brand-600 dark:text-brand-400">{activeLog ? activeLog.speed : 0} km/h</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Progress:</span>
                <span className="font-bold">{currentIndex + 1} / {logs.length} points</span>
              </div>
            </div>

            {/* Play buttons */}
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={togglePlay}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/10 transition"
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              </button>

              <button
                onClick={handleSpeedChange}
                className="flex items-center gap-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                <FastForward className="h-4 w-4" />
                {playbackSpeed}x
              </button>
            </div>

            {/* Scrub bar */}
            <div>
              <input
                type="range"
                min="0"
                max={logs.length - 1}
                value={currentIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentIndex(parseInt(e.target.value));
                }}
                className="w-full accent-brand-600 cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-slate-400 mt-1 font-mono">
                <span>Start</span>
                <span>End</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Playback Map */}
      <div className="flex-1 h-full z-0 relative">
        <MapContainer
          center={activeCenter}
          zoom={14}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {logs.length > 0 && <ChangeMapView center={activeCenter} />}

          {/* Draw trace path */}
          {logs.length > 0 && (
            <>
              <Polyline
                positions={polylineCoords}
                pathOptions={{ 
                  color: '#3b82f6', // Blue 500
                  weight: 5, 
                  opacity: 0.7 
                }}
              />

              {/* Dot markers along coordinates */}
              {logs.map((log, idx) => {
                if (idx % 10 === 0 || idx === 0 || idx === logs.length - 1) {
                  return (
                    <Marker
                      key={log._id}
                      position={[log.latitude, log.longitude]}
                      icon={getStopDot()}
                    >
                      <Popup>
                        <div className="p-2 text-[10px] space-y-1">
                          <p><strong>Log Point:</strong> #{idx + 1}</p>
                          <p><strong>Time:</strong> {new Date(log.timestamp).toLocaleString()}</p>
                          <p><strong>Speed:</strong> {log.speed} km/h</p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                }
                return null;
              })}

              {/* Animated bus marker representing live point */}
              {activeLog && (
                <Marker
                  position={[activeLog.latitude, activeLog.longitude]}
                  icon={getHistoryIcon(activeBus?.busNumber || 'BUS')}
                >
                  <Popup>
                    <div className="p-2 text-xs">
                      <p className="font-bold text-brand-600">{activeBus?.busNumber}</p>
                      <p className="text-slate-500 font-semibold mt-1">Speed: {activeLog.speed} km/h</p>
                      <p className="text-slate-400 mt-0.5">{new Date(activeLog.timestamp).toLocaleTimeString()}</p>
                    </div>
                  </Popup>
                </Marker>
              )}
            </>
          )}
        </MapContainer>
      </div>
    </div>
  );
};

export default HistoryPlayback;
