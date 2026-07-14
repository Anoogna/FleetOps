import axios from 'axios';

export interface RouteGeometry {
  type: 'LineString';
  coordinates: [number, number][]; // [lng, lat]
}

export interface RouteResult {
  geometry: RouteGeometry;
  distanceKm: number;
  durationMinutes: number;
}

export class RouteService {
  /**
   * Get route between warehouse and customer
   */
  static async calculateRoute(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number
  ): Promise<RouteResult> {
    const apiKey = process.env.OPENROUTESERVICE_API_KEY;

    if (apiKey) {
      try {
        console.log(`[Route] Fetching OpenRouteService route from [${originLng}, ${originLat}] to [${destLng}, ${destLat}]`);
        const url = `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${apiKey}&start=${originLng},${originLat}&end=${destLng},${destLat}`;
        const response = await axios.get(url, { timeout: 5000 });

        if (response.data && response.data.features && response.data.features[0]) {
          const feature = response.data.features[0];
          const geometry = feature.geometry as RouteGeometry;
          const properties = feature.properties || {};
          const summary = properties.summary || {};
          const distanceKm = summary.distance ? summary.distance / 1000 : 0;
          const durationMinutes = summary.duration ? Math.round(summary.duration / 60) : 0;
          
          console.log(`[Route] Successfully retrieved ORS route. Distance: ${distanceKm} km, Duration: ${durationMinutes} min`);
          return {
            geometry,
            distanceKm: parseFloat(distanceKm.toFixed(1)),
            durationMinutes: durationMinutes || 15,
          };
        }
      } catch (err) {
        console.error('[Route] OpenRouteService API failed, falling back to mock route. Error:', (err as Error).message);
      }
    }

    // Fallback: Generate mock path (straight line with slight deviations to simulate roads)
    return this.generateMockRoute(originLat, originLng, destLat, destLng);
  }

  /**
   * Helper to calculate Haversine distance in km
   */
  private static calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Generate 15-20 points along the path between origin and destination with slight road-like offsets
   */
  private static generateMockRoute(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number
  ): RouteResult {
    const coordinates: [number, number][] = [];
    const steps = 20;

    // Haversine distance
    const distanceKm = this.calculateDistance(originLat, originLng, destLat, destLng);
    // Assume average speed is 50 km/h, so time = distance / 50 * 60 minutes
    const durationMinutes = Math.max(15, Math.round((distanceKm / 50) * 60));

    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      // Interpolate lat/lng
      let lat = originLat + (destLat - originLat) * ratio;
      let lng = originLng + (destLng - originLng) * ratio;

      // Add a slight sine wave deviation to simulate turns in the road (except for start and end)
      if (i > 0 && i < steps) {
        const devFactor = 0.005; // degree offset max
        const devLat = Math.sin(ratio * Math.PI * 4) * devFactor;
        const devLng = Math.cos(ratio * Math.PI * 4) * devFactor;
        lat += devLat;
        lng += devLng;
      }

      // GeoJSON expects [lng, lat]
      coordinates.push([lng, lat]);
    }

    return {
      geometry: {
        type: 'LineString',
        coordinates,
      },
      distanceKm: parseFloat(distanceKm.toFixed(1)),
      durationMinutes,
    };
  }
}
