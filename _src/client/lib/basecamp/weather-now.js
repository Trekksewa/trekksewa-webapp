// Weather right now at a few points on the 3D map, from Open-Meteo (free, no key, CC BY 4.0).
// The request goes from the visitor's browser with the coordinates of those points only.
// Open-Meteo refreshes "current" conditions every 15 minutes, so that is how long we keep them;
// the last good answer is kept for when the connection drops.

import { request } from '../weather.js';
import * as store from '../store.js';

export const FRESH = 15 * 60 * 1000;
const KEY = 'wx-now:basecamp';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Snow, snow grains and snow showers in the WMO weather codes. */
export const snowing = (code, fall = 0) => fall > 0 || (code >= 71 && code <= 77) || code === 85 || code === 86;

/** `points` is [{ id, name, lat, lon, alt }]. Returns { spots, fetchedAt, stale }. */
export async function weatherNow(points, { force = false } = {}) {
  const cached = store.get(KEY);
  const fits = cached && cached.ids?.join() === points.map((p) => p.id).join();
  if (!force && fits && Date.now() - cached.fetchedAt < FRESH) return { ...cached, stale: false };
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','),
    longitude: points.map((p) => p.lon).join(','),
    elevation: points.map((p) => p.alt).join(','),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,snowfall,is_day',
    hourly: 'wind_speed_300hPa,wind_direction_300hPa,freezing_level_height',
    daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'Asia/Kathmandu',
    forecast_days: '1',
    wind_speed_unit: 'kmh',
  });
  try {
    const json = await request(params);
    const list = Array.isArray(json) ? json : [json];
    if (list.length !== points.length || !list.every((x) => x?.current && x.hourly && x.daily)) throw new Error('unexpected response');
    const spots = list.map((x, i) => {
      const c = x.current;
      const hour = x.hourly.time.indexOf(`${c.time.slice(0, 13)}:00`);
      return {
        ...points[i],
        time: c.time,
        temp: c.temperature_2m,
        feels: c.apparent_temperature,
        code: c.weather_code,
        wind: c.wind_speed_10m,
        gust: c.wind_gusts_10m,
        windFrom: c.wind_direction_10m,
        cloud: c.cloud_cover,
        snow: c.snowfall,
        isDay: c.is_day === 1,
        jet: hour >= 0 ? x.hourly.wind_speed_300hPa[hour] : null,
        jetFrom: hour >= 0 ? x.hourly.wind_direction_300hPa[hour] : null,
        freezing: hour >= 0 ? x.hourly.freezing_level_height[hour] : null,
        low: x.daily.temperature_2m_min[0],
        high: x.daily.temperature_2m_max[0],
        sunrise: x.daily.sunrise[0],
        sunset: x.daily.sunset[0],
      };
    });
    const entry = { ids: points.map((p) => p.id), spots, fetchedAt: Date.now() };
    store.set(KEY, entry);
    return { ...entry, stale: false };
  } catch (e) {
    if (fits) return { ...cached, stale: true };
    throw e;
  }
}

/** Minutes since midnight in Nepal, now. */
export function nepalMinutes(date = new Date()) {
  const [h, m] = date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kathmandu', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  return (h % 24) * 60 + m;
}

const minutesOf = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

/** Which of the map's four skies fits a time of day, given that day's sunrise and sunset. */
export function skyFor(minutes, sunrise, sunset) {
  const [rise, set] = [minutesOf(sunrise), minutesOf(sunset)];
  if (minutes >= rise - 40 && minutes < rise + 50) return 'sunrise';
  if (minutes >= set - 50 && minutes < set + 40) return 'sunset';
  if (minutes >= rise + 50 && minutes < set - 50) return 'day';
  return 'night';
}
