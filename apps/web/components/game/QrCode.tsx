'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCode({ value, size = 260 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(value, {
      margin: 1,
      width: size * 2,
      color: { dark: '#140a24', light: '#ede6f7' },
    }).then(setSrc);
  }, [value, size]);
  return src ? (
    <img
      src={src}
      width={size}
      height={size}
      alt={`QR para entrar: ${value}`}
      className="rounded-2xl"
    />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-2xl bg-noche-3" />
  );
}
