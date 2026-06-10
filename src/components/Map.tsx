import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import axios from 'axios';
import type { Bus, Route, Stop } from '../types';

interface MapProps {
  buses: Bus[];
  selectedBus: Bus | null;
  routes: Route[];
  selectedRoute: Route | null;
}

// Center of Kolkata
const DEFAULT_CENTER: [number, number] = [22.5726, 88.3639];
const DEFAULT_ZOOM = 12;

// Custom Leaflet hook to update center and zoom
const ChangeMapView: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true, duration: 1.0 });
  }, [center, zoom, map]);
  return null;
};

// Road tracing routing line component using OSRM
const RoadPolyline: React.FC<{ stops: Stop[] }> = ({ stops }) => {
  const [coords, setCoords] = useState<[number, number][]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (stops.length < 2) return;

    const sortedStops = [...stops].sort((a, b) => a.stopOrder - b.stopOrder);
    const coordsStr = sortedStops.map((s) => `${s.longitude},${s.latitude}`).join(';');

    const fetchRoadRoute = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`
        );
        const geojson = response.data.routes[0].geometry;
        const roadCoords: [number, number][] = geojson.coordinates.map((c: number[]) => [c[1], c[0]]);
        setCoords(roadCoords);
      } catch (err) {
        console.warn('OSRM routing failed, falling back to straight lines:', err);
        // Fallback to straight lines
        setCoords(sortedStops.map((s) => [s.latitude, s.longitude]));
      } finally {
        setLoading(false);
      }
    };

    fetchRoadRoute();
  }, [stops]);

  if (coords.length === 0) return null;

  return (
    <Polyline
      positions={coords}
      pathOptions={{
        color: '#8b5cf6', // Violet 500
        weight: 5,
        opacity: 0.8,
        dashArray: loading ? '6, 6' : undefined
      }}
    />
  );
};

// Create a custom SVG Bus Icon based on status
const getBusIcon = (status: 'running' | 'delayed' | 'offline', busNumber: string) => {
  const colorMap = {
    running: 'bg-green-500 text-white border-green-200 dark:border-green-800',
    delayed: 'bg-amber-500 text-white border-amber-200 dark:border-amber-800',
    offline: 'bg-slate-400 text-white border-slate-200 dark:border-slate-700',
  };

  const pingEffect = status === 'running' 
    ? '<span class="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 animate-ping-slow"></span>' 
    : '';

  return L.divIcon({
    html: `
      <div class="relative flex flex-col items-center">
        <!-- Bus Bubble -->
        <div class="relative flex items-center justify-center w-10 h-10 rounded-full shadow-lg border-2 ${colorMap[status]}">
          ${pingEffect}
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="relative z-10">
            <rect x="3" y="4" width="18" height="15" rx="2" />
            <path d="M4 11h16M8 15h.01M16 15h.01M6 19v2M18 19v2" />
          </svg>
        </div>
        <!-- Tiny Label -->
        <span class="mt-1 px-1.5 py-0.5 text-[9px] font-bold bg-slate-900/90 text-white rounded border border-slate-700 shadow-sm whitespace-nowrap z-20">
          ${busNumber}
        </span>
      </div>
    `,
    className: 'custom-bus-marker',
    iconSize: [40, 56],
    iconAnchor: [20, 36],
    popupAnchor: [0, -36]
  });
};

// Create a custom stop icon
const getStopIcon = (stopName: string, isTerminal: boolean) => {
  return L.divIcon({
    html: `
      <div class="relative flex flex-col items-center">
        <div class="h-3 w-3 rounded-full ${isTerminal ? 'bg-brand-600 ring-4 ring-brand-600/30' : 'bg-slate-600 dark:bg-slate-300 ring-2 ring-slate-400/30'} border border-white shadow-md"></div>
        <span class="absolute top-4 bg-slate-950/80 text-white text-[8px] font-semibold px-1 py-0.5 rounded shadow-sm whitespace-nowrap hidden group-hover:block pointer-events-none">
          ${stopName}
        </span>
      </div>
    `,
    className: 'custom-stop-marker group',
    iconSize: [12, 12],
    iconAnchor: [6, 6]
  });
};

const MapComponent: React.FC<MapProps> = ({ buses, selectedBus, selectedRoute }) => {
  // Determine Map Center and Zoom
  let center: [number, number] = DEFAULT_CENTER;
  let zoom = DEFAULT_ZOOM;

  if (selectedBus && selectedBus.lastLatitude && selectedBus.lastLongitude) {
    center = [selectedBus.lastLatitude, selectedBus.lastLongitude];
    zoom = 15; // Zoom in on the selected bus
  } else if (selectedRoute && selectedRoute.stops.length > 0) {
    // Center on the first stop of the route
    center = [selectedRoute.stops[0].latitude, selectedRoute.stops[0].longitude];
    zoom = 13;
  }

  // Generate paths for active routes
  const activeRoutesToDraw = selectedRoute 
    ? [selectedRoute]
    : selectedBus && selectedBus.routeId 
      ? [selectedBus.routeId] 
      : [];

  return (
    <div className="h-full w-full relative">
      <MapContainer 
        center={center} 
        zoom={zoom} 
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Change View hook */}
        <ChangeMapView center={center} zoom={zoom} />

        {/* Draw Bus Markers */}
        {buses.map((bus) => {
          if (!bus.lastLatitude || !bus.lastLongitude) return null;
          return (
            <Marker
              key={bus._id}
              position={[bus.lastLatitude, bus.lastLongitude]}
              icon={getBusIcon(bus.status, bus.busNumber)}
            >
              <Popup>
                <div className="p-3 w-56 text-slate-800 dark:text-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-sm text-brand-600 dark:text-brand-400">{bus.busNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                      bus.status === 'running' 
                        ? 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-400'
                        : bus.status === 'delayed'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
                          : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {bus.status}
                    </span>
                  </div>
                  
                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <p className="truncate">
                      <strong className="text-slate-700 dark:text-slate-400">Route:</strong> {bus.routeId?.routeName || 'Not Assigned'}
                    </p>
                    <p>
                      <strong className="text-slate-700 dark:text-slate-400">Driver:</strong> {bus.driverName}
                    </p>
                    <p>
                      <strong className="text-slate-700 dark:text-slate-400">Speed:</strong> {bus.speed} km/h
                    </p>
                    <p>
                      <strong className="text-slate-700 dark:text-slate-400">Last Ping:</strong>{' '}
                      {bus.lastUpdated ? new Date(bus.lastUpdated).toLocaleTimeString() : 'N/A'}
                    </p>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Draw Route Paths & Stops */}
        {activeRoutesToDraw.map((route) => {
          return (
            <React.Fragment key={route._id}>
              {/* Route line along roads */}
              <RoadPolyline stops={route.stops} />
              
              {/* Draw Stops markers */}
              {route.stops.map((stop: Stop, idx) => {
                const isTerminal = idx === 0 || idx === route.stops.length - 1;
                return (
                  <Marker
                    key={stop._id || idx}
                    position={[stop.latitude, stop.longitude]}
                    icon={getStopIcon(stop.name, isTerminal)}
                  >
                    <Popup>
                      <div className="p-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Stop {stop.stopOrder}: {stop.name}
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </React.Fragment>
          );
        })}
      </MapContainer>
    </div>
  );
};

export default MapComponent;
