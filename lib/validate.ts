// Sunucudaki clean_phone ve place_order kurallarıyla aynı kalmalı.

export function cleanPhone(raw: string) {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('90')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (!/^[2-5]\d{9}$/.test(digits) || /^(\d)\1{9}$/.test(digits)) {
    return null;
  }
  return `0${digits}`;
}

export function deliveryError(input: { name: string; phone: string; address: string }) {
  if (input.name.trim().length < 2) {
    return 'Ad soyad en az 2 karakter olmalı.';
  }
  if (!cleanPhone(input.phone)) {
    return 'Geçerli bir telefon numarası gir.';
  }
  const address = input.address.trim();
  if (address.length < 10 || !/\s/.test(address)) {
    return 'Adres daha ayrıntılı olmalı.';
  }
  return null;
}
