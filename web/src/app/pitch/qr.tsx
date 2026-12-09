"use client";

import { QRCodeSVG } from "qrcode.react";

/** QR-код на демо (рисуется в браузере — qrcode.react использует хуки). */
export function PitchQr({ value, label }: { value: string; label: string }) {
  return <QRCodeSVG value={value} level="M" marginSize={0} fgColor="#2b1b12" bgColor="#ffffff" title={label} role="img" />;
}
