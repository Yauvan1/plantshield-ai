import { NextResponse } from 'next/server';

export const revalidate = 900;
export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get('city')?.trim();
  if (!city || city.length < 2 || city.length > 100) return NextResponse.json({ error: 'Enter a city name (2 to 100 characters).' }, { status: 400 });
  try {
    const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`, { next: { revalidate: 86400 } });
    if (!geoResponse.ok) throw new Error('Geocoding unavailable');
    const geodata = await geoResponse.json();
    const place = geodata.results?.[0];
    if (!place) return NextResponse.json({ error: `No matching city found for “${city}”. Try a nearby city.` }, { status: 404 });
    const weatherResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation_probability&forecast_days=2&timezone=auto`, { next: { revalidate: 900 } });
    if (!weatherResponse.ok) throw new Error('Forecast unavailable');
    const weather = await weatherResponse.json();
    const now = new Date(weather.current.time).getTime();
    const hourlyIndex = weather.hourly.time.reduce((best: number, time: string, i: number) => Math.abs(new Date(time).getTime() - now) < Math.abs(new Date(weather.hourly.time[best]).getTime() - now) ? i : best, 0);
    const code = Number(weather.current.weather_code);
    const description = code === 0 ? 'Clear sky' : code <= 3 ? 'Partly cloudy' : code <= 48 ? 'Foggy' : code <= 67 ? 'Rain nearby' : code <= 77 ? 'Snow nearby' : code <= 82 ? 'Showers' : code <= 86 ? 'Snow showers' : 'Thunderstorms possible';
    const nextSixHours = weather.hourly.precipitation_probability.slice(hourlyIndex, hourlyIndex + 6);
    return NextResponse.json({ place: `${place.name}${place.admin1 ? `, ${place.admin1}` : ''}${place.country_code ? ` · ${place.country_code}` : ''}`, latitude: place.latitude, longitude: place.longitude, timezone: weather.timezone, temperature: weather.current.temperature_2m, humidity: weather.current.relative_humidity_2m, rainChance: nextSixHours.length ? Math.max(...nextSixHours) : null, precipitation: weather.current.precipitation, wind: weather.current.wind_speed_10m, code, description, observedAt: weather.current.time });
  } catch (error) {
    console.error('Weather request failed', error);
    return NextResponse.json({ error: 'Weather data is temporarily unavailable. Please try again.' }, { status: 502 });
  }
}
