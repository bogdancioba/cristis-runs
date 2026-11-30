/**
 * Real geography for "distance equivalent" fun stats.
 * Distances are great-circle (straight-line, "în linie dreaptă") distances computed
 * from city-centre coordinates — they are distance equivalents, not road routes.
 */

export interface City {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Romanian cities can be chosen as "home". */
  home?: boolean;
}

export const CITIES: City[] = [
  { id: 'sibiu', name: 'Sibiu', lat: 45.7971, lon: 24.152, home: true },
  { id: 'bucuresti', name: 'București', lat: 44.4268, lon: 26.1025, home: true },
  { id: 'brasov', name: 'Brașov', lat: 45.6427, lon: 25.5887, home: true },
  { id: 'cluj', name: 'Cluj-Napoca', lat: 46.7712, lon: 23.6236, home: true },
  { id: 'alba-iulia', name: 'Alba Iulia', lat: 46.0733, lon: 23.5805, home: true },
  { id: 'targu-mures', name: 'Târgu Mureș', lat: 46.5455, lon: 24.5625, home: true },
  { id: 'timisoara', name: 'Timișoara', lat: 45.7489, lon: 21.2087, home: true },
  { id: 'iasi', name: 'Iași', lat: 47.1585, lon: 27.6014, home: true },
  { id: 'constanta', name: 'Constanța', lat: 44.1598, lon: 28.6348, home: true },
  { id: 'oradea', name: 'Oradea', lat: 47.0465, lon: 21.9189, home: true },
  { id: 'craiova', name: 'Craiova', lat: 44.3302, lon: 23.7949, home: true },
  { id: 'medias', name: 'Mediaș', lat: 46.1667, lon: 24.35, home: true },
  { id: 'fagaras', name: 'Făgăraș', lat: 45.8416, lon: 24.9731, home: true },
  { id: 'sighisoara', name: 'Sighișoara', lat: 46.2197, lon: 24.7964, home: true },
  { id: 'ramnicu-valcea', name: 'Râmnicu Vâlcea', lat: 45.0997, lon: 24.3693, home: true },
  { id: 'pitesti', name: 'Pitești', lat: 44.8565, lon: 24.8692, home: true },
  { id: 'arad', name: 'Arad', lat: 46.1866, lon: 21.3123, home: true },
  { id: 'suceava', name: 'Suceava', lat: 47.6514, lon: 26.2556, home: true },
  { id: 'galati', name: 'Galați', lat: 45.4353, lon: 28.008, home: true },
  { id: 'budapesta', name: 'Budapesta', lat: 47.4979, lon: 19.0402 },
  { id: 'viena', name: 'Viena', lat: 48.2082, lon: 16.3738 },
  { id: 'belgrad', name: 'Belgrad', lat: 44.7866, lon: 20.4489 },
  { id: 'sofia', name: 'Sofia', lat: 42.6977, lon: 23.3219 },
  { id: 'chisinau', name: 'Chișinău', lat: 47.0105, lon: 28.8638 },
  { id: 'istanbul', name: 'Istanbul', lat: 41.0082, lon: 28.9784 },
  { id: 'atena', name: 'Atena', lat: 37.9838, lon: 23.7275 },
  { id: 'praga', name: 'Praga', lat: 50.0755, lon: 14.4378 },
  { id: 'munchen', name: 'München', lat: 48.1351, lon: 11.582 },
  { id: 'berlin', name: 'Berlin', lat: 52.52, lon: 13.405 },
  { id: 'roma', name: 'Roma', lat: 41.9028, lon: 12.4964 },
  { id: 'paris', name: 'Paris', lat: 48.8566, lon: 2.3522 },
  { id: 'bruxelles', name: 'Bruxelles', lat: 50.8503, lon: 4.3517 },
  { id: 'amsterdam', name: 'Amsterdam', lat: 52.3676, lon: 4.9041 },
  { id: 'londra', name: 'Londra', lat: 51.5074, lon: -0.1278 },
  { id: 'madrid', name: 'Madrid', lat: 40.4168, lon: -3.7038 },
  { id: 'lisabona', name: 'Lisabona', lat: 38.7223, lon: -9.1393 },
  { id: 'varsovia', name: 'Varșovia', lat: 52.2297, lon: 21.0122 },
  { id: 'kiev', name: 'Kiev', lat: 50.4501, lon: 30.5234 },
  { id: 'stockholm', name: 'Stockholm', lat: 59.3293, lon: 18.0686 },
  { id: 'oslo', name: 'Oslo', lat: 59.9139, lon: 10.7522 },
  { id: 'copenhaga', name: 'Copenhaga', lat: 55.6761, lon: 12.5683 },
  { id: 'dublin', name: 'Dublin', lat: 53.3498, lon: -6.2603 },
  { id: 'reykjavik', name: 'Reykjavík', lat: 64.1466, lon: -21.9426 },
  { id: 'moscova', name: 'Moscova', lat: 55.7558, lon: 37.6173 },
  { id: 'cairo', name: 'Cairo', lat: 30.0444, lon: 31.2357 },
  { id: 'dubai', name: 'Dubai', lat: 25.2048, lon: 55.2708 },
  { id: 'new-york', name: 'New York', lat: 40.7128, lon: -74.006 },
  { id: 'tokyo', name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  { id: 'cape-town', name: 'Cape Town', lat: -33.9249, lon: 18.4241 },
  { id: 'sydney', name: 'Sydney', lat: -33.8688, lon: 151.2093 },
];

/** Equatorial circumference of the Earth, km. */
export const EARTH_CIRCUMFERENCE_KM = 40_075;

const EARTH_MEAN_RADIUS_KM = 6371.0088;

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_MEAN_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export interface Route {
  from: City;
  to: City;
  km: number;
}

export function cityById(id: string): City {
  return CITIES.find((c) => c.id === id) ?? CITIES[0];
}

/** Routes from the home city to every other city, shortest first. */
export function routesFrom(homeId: string): Route[] {
  const home = cityById(homeId);
  return CITIES.filter((c) => c.id !== home.id)
    .map((to) => ({ from: home, to, km: haversineKm(home, to) }))
    .sort((a, b) => a.km - b.km);
}

export interface DistanceEquivalent {
  /** Longest route that the distance fully covers. */
  covered: Route | null;
  /** Next route not yet covered. */
  next: Route | null;
  remainingKm: number | null;
  earthFraction: number;
}

export function distanceEquivalent(km: number, homeId: string): DistanceEquivalent {
  const routes = routesFrom(homeId);
  let covered: Route | null = null;
  let next: Route | null = null;
  for (const r of routes) {
    if (r.km <= km) covered = r;
    else {
      next = r;
      break;
    }
  }
  return {
    covered,
    next,
    remainingKm: next ? next.km - km : null,
    earthFraction: km / EARTH_CIRCUMFERENCE_KM,
  };
}
