/**
 * Map Tile Provider Configuration for Leaflet
 * 
 * Supports configurable, compliant, production-ready tile providers:
 * - 'carto' (default): Free, fast, reliable OSM-based tiles via CARTO Voyager (zero API key needed)
 * - 'carto_positron': Clean light-mode OSM-based tiles via CARTO Positron
 * - 'osm': Canonical OpenStreetMap HTTPS tile endpoint with strict-origin referrer policy
 * - 'maptiler': MapTiler Streets with configurable API key
 * - 'stadia': Stadia Maps with configurable API key
 * - 'custom': User-defined tile URL & attribution from environment variables
 */

import L from 'leaflet';

export interface TileProviderConfig {
  id: string;
  name: string;
  url: string;
  options: L.TileLayerOptions & { referrerPolicy?: string };
}

export function getCartoVoyagerConfig(apiKey?: string): TileProviderConfig {
  const key = apiKey || import.meta.env.VITE_CARTO_API_KEY;
  const url = key
    ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`
    : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

  return {
    id: 'carto_voyager',
    name: 'CARTO Voyager (OpenStreetMap)',
    url,
    options: {
      maxZoom: 20,
      subdomains: ['a', 'b', 'c', 'd'],
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      crossOrigin: true,
    },
  };
}

export function getCartoPositronConfig(apiKey?: string): TileProviderConfig {
  const key = apiKey || import.meta.env.VITE_CARTO_API_KEY;
  const url = key
    ? `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`
    : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

  return {
    id: 'carto_positron',
    name: 'CARTO Positron (OpenStreetMap)',
    url,
    options: {
      maxZoom: 20,
      subdomains: ['a', 'b', 'c', 'd'],
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      crossOrigin: true,
    },
  };
}

export const CARTO_VOYAGER_CONFIG: TileProviderConfig = getCartoVoyagerConfig();

export const CARTO_POSITRON_CONFIG: TileProviderConfig = getCartoPositronConfig();

export const OSM_STANDARD_CONFIG: TileProviderConfig = {
  id: 'osm',
  name: 'OpenStreetMap Standard',
  // Official canonical HTTPS URL without deprecated domain sharding
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  options: {
    maxZoom: 19,
    subdomains: [],
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOrigin: true,
  },
};

/**
 * Resolves the primary tile provider configuration based on environment variables
 */
export function getMapTileConfig(): TileProviderConfig {
  const provider = (import.meta.env.VITE_MAP_TILE_PROVIDER || 'carto').toLowerCase().trim();
  const customUrl = import.meta.env.VITE_MAP_TILE_URL;
  const customAttribution = import.meta.env.VITE_MAP_TILE_ATTRIBUTION;
  const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY;
  const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY;
  const stadiaKey = import.meta.env.VITE_STADIA_API_KEY;

  if (customUrl) {
    return {
      id: 'custom',
      name: 'Custom Tile Server',
      url: customUrl,
      options: {
        maxZoom: 19,
        attribution: customAttribution || '&copy; OpenStreetMap contributors',
        crossOrigin: true,
      },
    };
  }

  if (provider === 'maptiler' && mapTilerKey) {
    return {
      id: 'maptiler',
      name: 'MapTiler Streets',
      url: `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${mapTilerKey}`,
      options: {
        maxZoom: 20,
        attribution:
          '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
        crossOrigin: true,
      },
    };
  }

  if (provider === 'stadia' && stadiaKey) {
    return {
      id: 'stadia',
      name: 'Stadia Maps',
      url: `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${stadiaKey}`,
      options: {
        maxZoom: 20,
        attribution:
          '&copy; <a href="https://stadiamaps.com/" target="_blank">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
        crossOrigin: true,
      },
    };
  }

  if (provider === 'osm') {
    return OSM_STANDARD_CONFIG;
  }

  if (provider === 'carto_positron') {
    return getCartoPositronConfig(cartoApiKey);
  }

  // Default to CARTO Voyager: high reliability, modern styling, with API key if configured
  return getCartoVoyagerConfig(cartoApiKey);
}

/**
 * Returns a reliable fallback tile provider configuration if primary fails
 */
export function getFallbackTileConfig(primaryId: string): TileProviderConfig {
  const cartoApiKey = import.meta.env.VITE_CARTO_API_KEY;
  if (primaryId === 'carto_voyager') {
    return getCartoPositronConfig(cartoApiKey);
  }
  return getCartoVoyagerConfig(cartoApiKey);
}
