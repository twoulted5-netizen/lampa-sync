import qrcode from 'qrcode-generator';

export function createDeviceAuthQrSvg(url) {
  const value = String(url || '').trim();
  if (!value) return null;

  try {
    const qr = qrcode(0, 'Q');
    qr.addData(value, 'Byte');
    qr.make();
    return qr.createSvgTag(5, 4);
  } catch {
    return null;
  }
}
