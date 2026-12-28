import { useEffect, useState } from 'react';

// Geri sayımlar telefonun saatine değil sunucunun saatine göre işler.
let offset = 0;

export function syncClock(serverNow: number, askedAt: number) {
  const answeredAt = Date.now();
  offset = serverNow - (askedAt + answeredAt) / 2;
}

export function serverNow() {
  return Date.now() + offset;
}

export function useServerNow() {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Gün varsa "2 Gün 05 Saat 10 Dakika", yoksa saat, dakika ve saniye gösterilir.
export function splitTime(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  if (days > 0) {
    return [
      { label: 'Gün', value: String(days) },
      { label: 'Saat', value: pad(hours) },
      { label: 'Dakika', value: pad(minutes) },
    ];
  }
  return [
    { label: 'Saat', value: pad(hours) },
    { label: 'Dakika', value: pad(minutes) },
    { label: 'Saniye', value: pad(total % 60) },
  ];
}
