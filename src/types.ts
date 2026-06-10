export interface User {
  _id: string;
  name: string;
  email: string;
  role: 'admin' | 'operator';
  createdAt: string;
  updatedAt: string;
}

export interface Stop {
  _id?: string;
  name: string;
  latitude: number;
  longitude: number;
  stopOrder: number;
}

export interface Route {
  _id: string;
  routeName: string;
  startPoint: string;
  endPoint: string;
  stops: Stop[];
  createdAt: string;
  updatedAt: string;
}

export interface Bus {
  _id: string;
  busNumber: string;
  routeId: Route | null; // Populated
  driverName: string;
  driverPhone?: string;
  status: 'running' | 'delayed' | 'offline';
  deviceId: string;
  speed: number;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastUpdated: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Schedule {
  _id: string;
  busId: Bus; // Populated
  routeId: Route; // Populated
  departureTime: string;
  arrivalTime: string;
  daysOfWeek: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GPSLog {
  _id: string;
  busId: string;
  latitude: number;
  longitude: number;
  speed: number;
  timestamp: string;
  createdAt: string;
}
