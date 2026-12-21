"use client";

import React, { useMemo } from "react";
import QRCode from "qrcode";

export interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
  darkColor?: string;
  lightColor?: string;
  className?: string;
}

export function QrCodeSvg({
  value,
  size = 136,
  label,
  darkColor = "#1C1C24",
  lightColor = "#FFFFFF",
  className = "",
}: QrCodeSvgProps) {
  const qrGeometry = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      const qr = QRCode.create(trimmed, { errorCorrectionLevel: "M" });
      const moduleCount = qr.modules.size;
      const quietZone = 2;
      const totalSize = moduleCount + quietZone * 2;
      const segments: string[] = [];

      for (let row = 0; row < moduleCount; row += 1) {
        for (let col = 0; col < moduleCount; col += 1) {
          if (qr.modules.get(row, col)) {
            const x = col + quietZone;
            const y = row + quietZone;
            segments.push(`M${x},${y}h1v1h-1z`);
          }
        }
      }

      return {
        viewBox: `0 0 ${totalSize} ${totalSize}`,
        pathData: segments.join(""),
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!qrGeometry) {
    return (
      <div
        className={`inline-flex flex-col items-center justify-center rounded-xl border border-line bg-surface p-3 text-center text-xs text-slate-500 ${className}`}
        style={{ width: size, height: size }}
        role="img"
        aria-label={label ? `Unavailable QR code for ${label}` : "Unavailable QR code"}
      >
        QR unavailable
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface p-2.5 shadow-sm ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={qrGeometry.viewBox}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label ? `QR code for ${label}` : `QR code for ${value}`}
        className="block rounded-md"
      >
        <rect width="100%" height="100%" fill={lightColor} />
        <path d={qrGeometry.pathData} fill={darkColor} />
      </svg>
      {label ? (
        <span className="font-mono text-[11px] font-semibold tracking-tight text-brand-charcoal tabular-nums">
          {label}
        </span>
      ) : null}
    </div>
  );
}
