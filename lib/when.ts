const months = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const pad = (value: number) => String(value).padStart(2, '0');

function dayNumber(date: Date) {
  return Math.round(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 86400000);
}

export function formatWhen(ms: number) {
  const date = new Date(ms);
  const today = new Date();
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const gap = dayNumber(date) - dayNumber(today);
  if (gap === 0) {
    return `Bugün, ${time}`;
  }
  if (gap === 1) {
    return `Yarın, ${time}`;
  }
  if (gap === -1) {
    return `Dün, ${time}`;
  }
  const year = date.getFullYear() === today.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${months[date.getMonth()]}${year}, ${time}`;
}

// Yönetim formundaki tarih yazımı: 25.12.2026 20:30
export function whenInput(ms: number | null) {
  if (ms == null) {
    return '';
  }
  const date = new Date(ms);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function parseWhen(text: string) {
  const match = text.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})[\s,]+(\d{1,2})[:.](\d{2})$/);
  if (!match) {
    return null;
  }
  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  const real =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute;
  return real ? date.getTime() : null;
}
