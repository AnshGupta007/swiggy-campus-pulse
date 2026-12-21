"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeSvg({ value, size = 180, label = "Thermal rack unlock QR code" }: QrCodeSvgProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 1,
      width: size,
      color: {
        dark: "#1C1C24",
        light: "#FFFFFF",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        role="img"
        aria-label={label}
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-xl border border-line bg-white text-xs text-[#4A4A58]"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className="overflow-hidden rounded-xl border border-line bg-white p-1"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
