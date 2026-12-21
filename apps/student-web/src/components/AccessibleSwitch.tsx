"use client";

import React from "react";

interface AccessibleSwitchProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  tone?: "orange" | "charcoal";
}

/**
 * Accessible toggle switch preserving native checkbox semantics, keyboard spacebar toggle,
 * role="switch", and high-contrast focus outlines without external polyfill bloat.
 */
export function AccessibleSwitch({
  id,
  checked,
  disabled = false,
  onChange,
  label,
  description,
  tone = "orange",
}: AccessibleSwitchProps) {
  const activeTrack = tone === "orange" ? "bg-brand-orange border-brand-orange-ink" : "bg-brand-charcoal border-brand-charcoal";

  return (
    <label
      htmlFor={id}
      className={`flex min-h-[44px] items-center justify-between gap-3 select-none ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-brand-charcoal">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs text-[#4A4A58]">{description}</span>
        ) : null}
      </span>
      <span className="relative inline-flex h-7 w-12 shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`block h-7 w-12 rounded-full border transition-colors ${
            checked ? activeTrack : "border-[#8A8A9A] bg-[#E4E4EC]"
          } peer-focus-visible:ring-2 peer-focus-visible:ring-brand-orange-ink peer-focus-visible:ring-offset-2`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
    </label>
  );
}
