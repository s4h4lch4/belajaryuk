/**
 * EMVCo QRIS Static -> Dynamic Converter (CRC16-CCITT False)
 * Converts a static GoPay Merchant QRIS string into a dynamic QRIS payload
 * with an exact pre-filled Rupiah amount (Tag 54).
 */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function generateDynamicQris(staticQris: string, amount: number): string | null {
  const raw = (staticQris || '').trim();
  if (!raw || raw.length < 20 || !raw.includes('5802ID')) {
    return null;
  }

  // Strip trailing CRC16 (6304XXXX)
  let withoutCrc = raw;
  const crcIdx = raw.lastIndexOf('6304');
  if (crcIdx !== -1 && crcIdx >= raw.length - 8) {
    withoutCrc = raw.slice(0, crcIdx);
  }

  // Switch point of initiation from static (010211) to dynamic (010212)
  let payload = withoutCrc.replace('010211', '010212');

  // Insert Tag 54 (Transaction Amount) right before 5802ID
  const cleanAmount = String(Math.max(1, Math.round(amount)));
  const amountTag = `54${String(cleanAmount.length).padStart(2, '0')}${cleanAmount}`;

  const countryIdx = payload.indexOf('5802ID');
  if (countryIdx === -1) return null;

  payload = payload.slice(0, countryIdx) + amountTag + payload.slice(countryIdx);
  const withCrcTag = `${payload}6304`;
  return `${withCrcTag}${crc16Ccitt(withCrcTag)}`;
}

/**
 * Extracts exact Rupiah amount from GoPay Merchant Android notification text.
 * Supports formats like:
 * - "Pembayaran QRIS Rp49.147 berhasil diterima"
 * - "Anda menerima Rp 149.235,00 dari QRIS"
 * - "Transaksi masuk sebesar IDR 15.321"
 */
export function extractAmountFromNotification(text: string): number | null {
  if (!text) return null;
  const normalized = text.replace(/\u00a0/g, ' ');
  const match = normalized.match(/(?:Rp\.?|IDR)\s*([0-9][0-9.,]*)/i);
  if (!match) return null;

  let numStr = match[1].trim();
  // Strip Indonesian decimal cents like ",00"
  numStr = numStr.replace(/,\d{2}$/, '');
  // Strip thousands separators (dots or commas)
  const digits = numStr.replace(/[.,]/g, '');
  const value = Number.parseInt(digits, 10);
  if (!Number.isFinite(value) || value < 100) return null;
  return value;
}
