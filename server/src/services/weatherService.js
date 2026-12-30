export async function getSprayWeatherAdvisory(lat = 19.9975, lon = 73.7898, locationName = 'Nashik, Maharashtra') {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=precipitation_probability,wind_speed_10m,temperature_2m&forecast_days=2&timezone=auto`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const c = data.current || {};
    const rainProb = Math.max(...(data.hourly?.precipitation_probability || [0]).slice(0, 6));
    return buildAdvisory({
      locationName,
      source: 'Open-Meteo Live API (Free)',
      temperature: c.temperature_2m ?? 28,
      humidity: c.relative_humidity_2m ?? 58,
      windSpeed: c.wind_speed_10m ?? 10,
      precipitation: c.precipitation ?? 0,
      rainProbabilityNext6h: rainProb,
    });
  } catch {
    return buildAdvisory({
      locationName,
      source: 'Offline Estimate (Configure internet for live Open-Meteo)',
      temperature: 29,
      humidity: 54,
      windSpeed: 11,
      precipitation: 0,
      rainProbabilityNext6h: 15,
    });
  }
}

function buildAdvisory(w) {
  const alerts = [];
  let status = 'SAFE';
  if (w.precipitation > 0.5 || w.rainProbabilityNext6h >= 60) {
    status = 'AVOID';
    alerts.push('High rain chance in next 6 hours — avoid spraying to prevent wash-off and wastage.');
  }
  if (w.windSpeed >= 18) {
    status = 'AVOID';
    alerts.push(`High wind (${w.windSpeed} km/h) — spray drift risk to nearby crops & operator.`);
  } else if (w.windSpeed >= 12) {
    if (status === 'SAFE') status = 'CAUTION';
    alerts.push(`Moderate wind (${w.windSpeed} km/h) — use low-drift nozzle.`);
  }
  if (w.temperature >= 35) {
    if (status === 'SAFE') status = 'CAUTION';
    alerts.push(`High temp (${w.temperature}°C) — spray early morning (6-9 AM) or evening (5-7 PM).`);
  }
  if (w.humidity >= 85) {
    alerts.push('High humidity detected — fungal disease pressure rising (monitor downy mildew / blight).');
  }
  if (alerts.length === 0) {
    alerts.push('Ideal spray window: low wind, no rain expected in next 6 hours.');
  }
  return {
    ...w,
    sprayStatus: status,
    bestWindow: status === 'AVOID' ? 'Wait until wind < 12 km/h & rain probability < 30%' : '6:00 AM – 9:30 AM or 4:30 PM – 6:30 PM',
    alerts,
    updatedAt: new Date().toISOString(),
  };
}
