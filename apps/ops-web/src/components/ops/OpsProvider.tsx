"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ConnectionStatus,
  OpsBootstrapPayload,
  OpsWaveDetail,
  SealToggleBody,
  SponsorCapexSummary,
  SponsorSlotToggleBody,
  TransitionWaveBody,
  VerifyQrBody,
} from "@/lib/types";

export interface OpsActionBanner {
  type: "success" | "error" | "warning";
  message: string;
}

export interface OpsContextValue {
  data: OpsBootstrapPayload | null;
  loading: boolean;
  error: string | null;
  selectedSiteId: string;
  selectedWaveId: string | null;
  setSelectedSiteId: (siteId: string) => void;
  setSelectedWaveId: (waveId: string | null) => void;
  siteWaves: OpsWaveDetail[];
  activeWave: OpsWaveDetail | null;
  busyWaveId: string | null;
  actionBanner: OpsActionBanner | null;
  clearActionBanner: () => void;
  refreshBootstrap: (siteId?: string) => Promise<void>;
  transitionWave: (
    waveId: string,
    body: TransitionWaveBody
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleSeal: (
    waveId: string,
    body: SealToggleBody
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyRiderQr: (
    body: VerifyQrBody
  ) => Promise<{ ok: boolean; error?: string; matchedRackId?: string }>;
  uploadRiderProof: (
    formDataOrMock: FormData | { mode: "mock-camera"; cubbyId?: string }
  ) => Promise<{
    ok: boolean;
    previewUrl?: string;
    remoteDropPhotoUrl?: string;
    error?: string;
  }>;
  toggleSponsorSlot: (
    body: SponsorSlotToggleBody
  ) => Promise<{ ok: boolean; error?: string }>;
  resetDemo: () => Promise<void>;
}

const DEFAULT_SITE_ID = "SITE-HOSTEL-B";

const OpsContext = createContext<OpsContextValue | null>(null);

function extractApiError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && "error" in payload) {
    const errObj = (payload as { error?: unknown }).error;
    if (errObj && typeof errObj === "object" && "message" in errObj) {
      const msg = (errObj as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim().length > 0) {
        return msg;
      }
    }
  }
  return fallback;
}

function pickSmartDefaultWave(waves: OpsWaveDetail[]): OpsWaveDetail | null {
  if (waves.length === 0) return null;

  const nonEmpty = waves.filter((w) => w.orders.length > 0);
  const pool = nonEmpty.length > 0 ? nonEmpty : waves;

  const priority: Array<OpsWaveDetail["wave"]["status"]> = [
    "LOCKED",
    "DISPATCHED",
    "OPEN",
    "RACK_DROPPED",
    "FALLBACK_ECO",
  ];

  for (const status of priority) {
    const match = pool.find((w) => w.wave.status === status);
    if (match) return match;
  }

  return pool[0] ?? null;
}

function replaceWaveInPayload(
  prev: OpsBootstrapPayload | null,
  updatedWave: OpsWaveDetail,
  connectionStatus?: ConnectionStatus,
  fallbackReason?: string | null
): OpsBootstrapPayload | null {
  if (!prev) return prev;
  const idx = prev.waves.findIndex((w) => w.wave.waveId === updatedWave.wave.waveId);
  const nextWaves =
    idx >= 0
      ? prev.waves.map((w, i) => (i === idx ? updatedWave : w))
      : [...prev.waves, updatedWave];

  return {
    ...prev,
    waves: nextWaves,
    ...(connectionStatus ? { connectionStatus } : {}),
    ...(fallbackReason !== undefined ? { fallbackReason } : {}),
  };
}

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<OpsBootstrapPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteIdState] = useState<string>(DEFAULT_SITE_ID);
  const [selectedWaveId, setSelectedWaveId] = useState<string | null>(null);
  const [busyWaveId, setBusyWaveId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<OpsActionBanner | null>(null);

  const inFlightRef = useRef<Set<string>>(new Set());
  const selectedSiteIdRef = useRef<string>(DEFAULT_SITE_ID);
  const activeWaveIdRef = useRef<string | null>(null);

  useEffect(() => {
    selectedSiteIdRef.current = selectedSiteId;
  }, [selectedSiteId]);

  const clearActionBanner = useCallback(() => {
    setActionBanner(null);
  }, []);

  const refreshBootstrap = useCallback(async (siteId?: string) => {
    const targetSiteId = siteId ?? selectedSiteIdRef.current ?? DEFAULT_SITE_ID;
    const guardKey = `bootstrap:${targetSiteId}`;
    if (inFlightRef.current.has(guardKey)) {
      return;
    }
    inFlightRef.current.add(guardKey);
    setLoading(true);

    try {
      const url = `/api/ops/bootstrap?siteId=${encodeURIComponent(targetSiteId)}`;
      const res = await fetch(url, {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) {
        const errJson: unknown = await res.json().catch(() => null);
        const message = extractApiError(
          errJson,
          `Bootstrap request failed (${res.status})`
        );
        setError(message);
        return;
      }

      const payload = (await res.json()) as OpsBootstrapPayload;
      setData(payload);
      setError(null);
      if (payload.selectedSiteId && payload.selectedSiteId !== selectedSiteIdRef.current) {
        setSelectedSiteIdState(payload.selectedSiteId);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Network error while syncing ops console";
      setError(message);
    } finally {
      inFlightRef.current.delete(guardKey);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap(DEFAULT_SITE_ID);
  }, [refreshBootstrap]);

  const setSelectedSiteId = useCallback(
    (siteId: string) => {
      selectedSiteIdRef.current = siteId;
      setSelectedSiteIdState(siteId);
      setSelectedWaveId(null);
      void refreshBootstrap(siteId);
    },
    [refreshBootstrap]
  );

  const siteWaves = useMemo(() => {
    if (!data) return [];
    return data.waves.filter((w) => w.wave.siteId === selectedSiteId);
  }, [data, selectedSiteId]);

  const activeWave = useMemo(() => {
    if (selectedWaveId) {
      const matched = siteWaves.find((w) => w.wave.waveId === selectedWaveId);
      if (matched) return matched;
    }
    return pickSmartDefaultWave(siteWaves);
  }, [siteWaves, selectedWaveId]);

  useEffect(() => {
    activeWaveIdRef.current = activeWave?.wave.waveId ?? null;
  }, [activeWave]);

  const transitionWave = useCallback(
    async (
      waveId: string,
      body: TransitionWaveBody
    ): Promise<{ ok: boolean; error?: string }> => {
      const guardKey = `transition:${waveId}`;
      if (inFlightRef.current.has(guardKey)) {
        return {
          ok: false,
          error: "A wave transition is already in progress. Please wait.",
        };
      }

      inFlightRef.current.add(guardKey);
      setBusyWaveId(waveId);

      try {
        const res = await fetch(
          `/api/ops/waves/${encodeURIComponent(waveId)}/transition`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        );

        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message = extractApiError(
            json,
            `Wave transition '${body.action}' failed (${res.status})`
          );
          setActionBanner({ type: "error", message });
          return { ok: false, error: message };
        }

        const successPayload = json as {
          wave: OpsWaveDetail;
          connectionStatus: ConnectionStatus;
          fallbackReason: string | null;
        };

        setData((prev) =>
          replaceWaveInPayload(
            prev,
            successPayload.wave,
            successPayload.connectionStatus,
            successPayload.fallbackReason
          )
        );
        setSelectedWaveId(successPayload.wave.wave.waveId);

        const actionLabelMap: Record<TransitionWaveBody["action"], string> = {
          LOCK: "Wave locked for Kitchen KOT prep",
          DISPATCH: "Wave dispatched to rider",
          RACK_DROP: "Wave dropped in thermal rack & sealed",
          SEED_DEMO_ORDERS: "Demo student orders added to wave",
        };
        const label = actionLabelMap[body.action];

        if (successPayload.connectionStatus === "DEGRADED_FALLBACK") {
          setActionBanner({
            type: "warning",
            message: `${label} locally (Port 4001 unreachable: ${successPayload.fallbackReason ?? "Degraded fallback"}).`,
          });
        } else {
          setActionBanner({
            type: "success",
            message: `${label} (${successPayload.wave.wave.waveId}).`,
          });
        }

        void refreshBootstrap(selectedSiteIdRef.current);
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Network error transitioning wave";
        setActionBanner({ type: "error", message });
        return { ok: false, error: message };
      } finally {
        inFlightRef.current.delete(guardKey);
        setBusyWaveId((current) => (current === waveId ? null : current));
      }
    },
    [refreshBootstrap]
  );

  const toggleSeal = useCallback(
    async (
      waveId: string,
      body: SealToggleBody
    ): Promise<{ ok: boolean; error?: string }> => {
      const guardKey = `seal:${waveId}`;
      if (inFlightRef.current.has(guardKey)) {
        return { ok: false, error: "Seal checklist update already in progress." };
      }

      inFlightRef.current.add(guardKey);
      setBusyWaveId(waveId);

      try {
        const res = await fetch(
          `/api/ops/waves/${encodeURIComponent(waveId)}/seal`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        );
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message = extractApiError(
            json,
            `Failed to update eco-pouch seals (${res.status})`
          );
          setActionBanner({ type: "error", message });
          return { ok: false, error: message };
        }

        const successPayload = json as {
          wave: OpsWaveDetail;
          connectionStatus: ConnectionStatus;
        };

        setData((prev) =>
          replaceWaveInPayload(
            prev,
            successPayload.wave,
            successPayload.connectionStatus
          )
        );
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Network error updating seal checklist";
        setActionBanner({ type: "error", message });
        return { ok: false, error: message };
      } finally {
        inFlightRef.current.delete(guardKey);
        setBusyWaveId((current) => (current === waveId ? null : current));
      }
    },
    []
  );

  const verifyRiderQr = useCallback(
    async (
      body: VerifyQrBody
    ): Promise<{ ok: boolean; error?: string; matchedRackId?: string }> => {
      const guardKey = `qr:${body.waveId}`;
      if (inFlightRef.current.has(guardKey)) {
        return { ok: false, error: "QR verification already in progress." };
      }

      inFlightRef.current.add(guardKey);
      setBusyWaveId(body.waveId);

      try {
        const res = await fetch("/api/ops/rider/verify-qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message = extractApiError(
            json,
            `Gate QR verification failed (${res.status})`
          );
          setActionBanner({ type: "error", message });
          return { ok: false, error: message };
        }

        const successPayload = json as {
          verified: true;
          waveId: string;
          rackId: string;
          verifiedAt: string;
          method: "RACK_ID" | "RACK_URI" | "SEAL_TOKEN";
          wave: OpsWaveDetail;
        };

        setData((prev) => replaceWaveInPayload(prev, successPayload.wave));
        setActionBanner({
          type: "success",
          message: `Gate Thermal Rack ${successPayload.rackId} verified (${successPayload.method}).`,
        });
        return { ok: true, matchedRackId: successPayload.rackId };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Network error verifying rack QR";
        setActionBanner({ type: "error", message });
        return { ok: false, error: message };
      } finally {
        inFlightRef.current.delete(guardKey);
        setBusyWaveId((current) => (current === body.waveId ? null : current));
      }
    },
    []
  );

  const uploadRiderProof = useCallback(
    async (
      formDataOrMock: FormData | { mode: "mock-camera"; cubbyId?: string }
    ): Promise<{
      ok: boolean;
      previewUrl?: string;
      remoteDropPhotoUrl?: string;
      error?: string;
    }> => {
      const guardKey = "upload-proof";
      if (inFlightRef.current.has(guardKey)) {
        return { ok: false, error: "Proof upload already in progress." };
      }

      inFlightRef.current.add(guardKey);
      const currentWaveId = activeWaveIdRef.current;

      try {
        let res: Response;
        if (formDataOrMock instanceof FormData) {
          if (currentWaveId && !formDataOrMock.has("waveId")) {
            formDataOrMock.append("waveId", currentWaveId);
          }
          res = await fetch("/api/ops/rider/upload-proof", {
            method: "POST",
            body: formDataOrMock,
          });
        } else {
          res = await fetch("/api/ops/rider/upload-proof", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...formDataOrMock,
              ...(currentWaveId ? { waveId: currentWaveId } : {}),
            }),
          });
        }

        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message = extractApiError(
            json,
            `Tamper-seal proof upload failed (${res.status})`
          );
          setActionBanner({ type: "error", message });
          return { ok: false, error: message };
        }

        const successPayload = json as {
          previewUrl: string;
          remoteDropPhotoUrl: string;
        };

        const targetWaveId =
          formDataOrMock instanceof FormData
            ? (formDataOrMock.get("waveId")?.toString() ?? currentWaveId)
            : currentWaveId;

        if (targetWaveId) {
          setData((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              waves: prev.waves.map((w) =>
                w.wave.waveId === targetWaveId
                  ? {
                      ...w,
                      dropProofPreviewUrl: successPayload.previewUrl,
                      remoteDropPhotoUrl: successPayload.remoteDropPhotoUrl,
                    }
                  : w
              ),
            };
          });
        }

        setActionBanner({
          type: "success",
          message: "Tamper-seal proof attached to drop confirmation.",
        });

        return {
          ok: true,
          previewUrl: successPayload.previewUrl,
          remoteDropPhotoUrl: successPayload.remoteDropPhotoUrl,
        };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Network error uploading seal proof";
        setActionBanner({ type: "error", message });
        return { ok: false, error: message };
      } finally {
        inFlightRef.current.delete(guardKey);
      }
    },
    []
  );

  const toggleSponsorSlot = useCallback(
    async (
      body: SponsorSlotToggleBody
    ): Promise<{ ok: boolean; error?: string }> => {
      const guardKey = `sponsor:${body.slotId}`;
      if (inFlightRef.current.has(guardKey)) {
        return { ok: false, error: "Sponsor slot update already in progress." };
      }

      inFlightRef.current.add(guardKey);

      try {
        const res = await fetch("/api/ops/admin/sponsor-slot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          const message = extractApiError(
            json,
            `Failed to update 3P sponsor slot (${res.status})`
          );
          setActionBanner({ type: "error", message });
          return { ok: false, error: message };
        }

        const successPayload = json as {
          sponsorCapex: SponsorCapexSummary;
          connectionStatus: ConnectionStatus;
        };

        setData((prev) =>
          prev
            ? {
                ...prev,
                sponsorCapex: successPayload.sponsorCapex,
                connectionStatus: successPayload.connectionStatus,
              }
            : prev
        );
        setActionBanner({
          type: "success",
          message: `Updated 3P sponsor slot ${body.slotId}.`,
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Network error updating sponsor slot";
        setActionBanner({ type: "error", message });
        return { ok: false, error: message };
      } finally {
        inFlightRef.current.delete(guardKey);
      }
    },
    []
  );

  const resetDemo = useCallback(async () => {
    const guardKey = "reset-demo";
    if (inFlightRef.current.has(guardKey)) return;

    inFlightRef.current.add(guardKey);
    setLoading(true);

    try {
      const res = await fetch("/api/ops/reset", {
        method: "POST",
      });
      if (!res.ok) {
        const json: unknown = await res.json().catch(() => null);
        const message = extractApiError(
          json,
          `Failed to reset demo state (${res.status})`
        );
        setActionBanner({ type: "error", message });
        return;
      }

      const payload = (await res.json()) as OpsBootstrapPayload;
      setData(payload);
      setError(null);
      selectedSiteIdRef.current = payload.selectedSiteId;
      setSelectedSiteIdState(payload.selectedSiteId);
      setSelectedWaveId(null);
      setActionBanner({
        type: "success",
        message: "Ops console reset to initial deterministic fixtures.",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Network error resetting demo state";
      setActionBanner({ type: "error", message });
    } finally {
      inFlightRef.current.delete(guardKey);
      setLoading(false);
    }
  }, []);

  const value = useMemo<OpsContextValue>(
    () => ({
      data,
      loading,
      error,
      selectedSiteId,
      selectedWaveId,
      setSelectedSiteId,
      setSelectedWaveId,
      siteWaves,
      activeWave,
      busyWaveId,
      actionBanner,
      clearActionBanner,
      refreshBootstrap,
      transitionWave,
      toggleSeal,
      verifyRiderQr,
      uploadRiderProof,
      toggleSponsorSlot,
      resetDemo,
    }),
    [
      data,
      loading,
      error,
      selectedSiteId,
      selectedWaveId,
      setSelectedSiteId,
      siteWaves,
      activeWave,
      busyWaveId,
      actionBanner,
      clearActionBanner,
      refreshBootstrap,
      transitionWave,
      toggleSeal,
      verifyRiderQr,
      uploadRiderProof,
      toggleSponsorSlot,
      resetDemo,
    ]
  );

  return <OpsContext.Provider value={value}>{children}</OpsContext.Provider>;
}

export function useOps(): OpsContextValue {
  const ctx = useContext(OpsContext);
  if (!ctx) {
    throw new Error("useOps must be used inside <OpsProvider>");
  }
  return ctx;
}
