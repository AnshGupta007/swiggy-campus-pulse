import "./_setup";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import {
  CAMPUS_SITES,
  INSTAMART_NIGHT_DROP_SKUS,
  MESS_SKIP_RULES,
  PRICING_RULES,
  WAVE_PARTNER_RESTAURANTS,
  WAVE_RULES,
  calculateWavePricing,
  generateRackCubbyIds,
} from "@campus-pulse/contracts";
import { GET as bootstrapGet } from "../src/app/api/ops/bootstrap/route";
import { POST as uploadProofPost } from "../src/app/api/ops/rider/upload-proof/route";
import { POST as verifyQrPost } from "../src/app/api/ops/rider/verify-qr/route";
import { POST as sealPost } from "../src/app/api/ops/waves/[waveId]/seal/route";
import { POST as transitionPost } from "../src/app/api/ops/waves/[waveId]/transition/route";
import {
  buildSponsorCapexSummary,
  createEatRightWellnessMetrics,
  createGateCongestionMetrics,
  createInitialMessSkipLedger,
  createInitialRiderEarnings,
} from "../src/lib/fixtures";
import { resetOpsStore } from "../src/lib/ops-store";

const savedEnv = {
  OPS_STANDALONE_ONLY: process.env.OPS_STANDALONE_ONLY,
  SWIGGY_MCP_MODE: process.env.SWIGGY_MCP_MODE,
  WAVE_ENGINE_URL: process.env.WAVE_ENGINE_URL,
  UPSTREAM_TIMEOUT_MS: process.env.UPSTREAM_TIMEOUT_MS,
};

function restoreEnv() {
  for (const [key, val] of Object.entries(savedEnv)) {
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
}

function makeJsonRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeUploadFormRequest(
  bytes: Uint8Array | null,
  filename: string,
  mimeType: string,
  fieldName = "file"
): Request {
  const form = new FormData();
  if (bytes !== null) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    form.append(fieldName, new Blob([copy.buffer], { type: mimeType }), filename);
  }
  return new Request("http://localhost:3001/api/ops/rider/upload-proof", {
    method: "POST",
    body: form,
  });
}

beforeEach(() => {
  process.env.OPS_STANDALONE_ONLY = "true";
  process.env.SWIGGY_MCP_MODE = "mock";
  process.env.WAVE_ENGINE_URL = "http://127.0.0.1:49999";
  process.env.UPSTREAM_TIMEOUT_MS = "1000";
  resetOpsStore();
});

afterEach(() => {
  restoreEnv();
  resetOpsStore();
});

describe("Gate 2 Challenger: State Machine & Concurrency", () => {
  it("prevents double-transition on parallel standalone DISPATCH calls (200 + 409)", async () => {
    await sealPost(
      makeJsonRequest("http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/seal", {
        orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103", "ORD-B-104"],
        sealed: true,
      }),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );

    const [r1, r2] = await Promise.all([
      transitionPost(
        makeJsonRequest(
          "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
          { action: "DISPATCH" }
        ),
        { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
      ),
      transitionPost(
        makeJsonRequest(
          "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
          { action: "DISPATCH" }
        ),
        { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
      ),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  });

  it("returns 409 TRANSITION_IN_PROGRESS for concurrent async transitions against upstream", async () => {
    const liveWaveId = "WAVE-HOSTEL-B-20261220-2030";
    const windowDate = "2026-12-20";
    let dispatchDelayDone = false;

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const sendJson = (status: number, data: unknown) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      };
      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(200, { status: "ok" });
      }
      if (req.method === "GET" && url.pathname === "/sites") {
        return sendJson(200, { sites: CAMPUS_SITES });
      }
      if (req.method === "GET" && url.pathname === "/catalog") {
        return sendJson(200, {
          restaurants: WAVE_PARTNER_RESTAURANTS,
          instamartNightDropSkus: INSTAMART_NIGHT_DROP_SKUS,
        });
      }
      if (req.method === "GET" && url.pathname === "/mess/credits/STU-101") {
        return sendJson(200, {
          studentId: "STU-101",
          monthKey: "2026-12",
          availableBalanceInr: 0,
          redeemedBalanceInr: 0,
          expiredBalanceInr: 0,
          skipsUsedThisMonth: 0,
          skipsRemainingThisMonth: 15,
          credits: [],
        });
      }
      const activeMatch = url.pathname.match(/^\/waves\/([^/]+)\/active$/);
      if (req.method === "GET" && activeMatch) {
        const siteId = decodeURIComponent(activeMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.siteId === siteId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          site,
          rackAvailability: { total: 24, available: 21, assigned: 3, dropped: 0, unlocked: 0, expired: 0 },
          evaluatedAt: `${windowDate}T20:20:00.000+05:30`,
          activeWaves:
            siteId === "SITE-HOSTEL-B"
              ? [
                  {
                    waveId: liveWaveId,
                    siteId: "SITE-HOSTEL-B",
                    windowTime: "20:30",
                    status: dispatchDelayDone ? "DISPATCHED" : "LOCKED",
                    ordersCount: 3,
                    minBatch: 3,
                    targetBatch: 4.5,
                    restaurantIds: ["REST-EATRIGHT-01"],
                    cubbyAssignments: {},
                    windowDate,
                    closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
                    secondsToClose: 300,
                    secondsToNudge: 0,
                    nudgeRequired: false,
                    neededForUnlock: 0,
                    batchMultiplier: 3,
                    fallbackReason: null,
                    clusterDistanceKm: 0,
                  },
                ]
              : [],
        });
      }
      const rackMatch = url.pathname.match(/^\/racks\/([^/]+)$/);
      if (req.method === "GET" && rackMatch) {
        const rackId = decodeURIComponent(rackMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.gateRackId === rackId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          rackId,
          site,
          capacity: { total: 24, available: 24, assigned: 0, dropped: 0, unlocked: 0, expired: 0 },
          pickupWindowMinutes: 15,
          cubbies: generateRackCubbyIds(24, 4).map((cubbyId) => ({
            rackId,
            cubbyId,
            status: "AVAILABLE",
            waveId: null,
            orderId: null,
            studentId: null,
            qrSealToken: null,
            qrUnlockPayload: null,
            otp: null,
            riderId: null,
            dropPhotoUrl: null,
            tamperSealVerified: false,
            assignedAt: null,
            droppedAt: null,
            pickupDeadlineAt: null,
            unlockedAt: null,
          })),
        });
      }
      if (req.method === "GET" && url.pathname === `/waves/${liveWaveId}`) {
        return sendJson(200, {
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: dispatchDelayDone ? "DISPATCHED" : "LOCKED",
            ordersCount: 3,
            minBatch: 3,
            targetBatch: 4.5,
            restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: { "ORD-1": "1A", "ORD-2": "1B", "ORD-3": "1C" },
          },
          metadata: {
            windowDate,
            closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            createdAt: `${windowDate}T20:10:00.000+05:30`,
            updatedAt: `${windowDate}T20:20:00.000+05:30`,
            lockedAt: `${windowDate}T20:20:00.000+05:30`,
            dispatchedAt: dispatchDelayDone ? `${windowDate}T20:21:00.000+05:30` : null,
            riderId: "RIDER-CAMPUS-01",
            fallbackReason: null,
            clusterDistanceKm: 0,
          },
          orders: ["1", "2", "3"].map((n) => ({
            orderId: `ORD-${n}`,
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            studentId: `STU-10${n}`,
            studentName: `Student ${n}`,
            roomNumber: `B-10${n}`,
            restaurantId: "REST-EATRIGHT-01",
            items: [{ itemId: "ITEM-ER-01", name: "Bowl", quantity: 1, unitPriceInr: 149 }],
            instamartItems: [],
            pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
            routing: "WAVE",
            cubbyId: `1${String.fromCharCode(64 + Number(n))}`,
            joinedAt: `${windowDate}T20:12:00.000+05:30`,
          })),
          events: [],
          clusterAnalysis: { winningCluster: null, candidateClusters: [] },
        });
      }
      if (req.method === "POST" && url.pathname === `/waves/${liveWaveId}/dispatch`) {
        await new Promise((r) => setTimeout(r, 150));
        dispatchDelayDone = true;
        return sendJson(200, {
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: "DISPATCHED",
            ordersCount: 3,
            minBatch: 3,
            targetBatch: 4.5,
            restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: {},
          },
          riderId: "RIDER-CAMPUS-01",
          dispatchedAt: `${windowDate}T20:21:00.000+05:30`,
        });
      }
      return sendJson(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    });

    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const port = (server.address() as AddressInfo).port;

    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      resetOpsStore();

      await bootstrapGet(
        new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
      );

      const [r1, r2] = await Promise.all([
        transitionPost(
          makeJsonRequest(
            `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
            { action: "DISPATCH", overrideSealCheck: true }
          ),
          { params: Promise.resolve({ waveId: liveWaveId }) }
        ),
        transitionPost(
          makeJsonRequest(
            `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
            { action: "DISPATCH", overrideSealCheck: true }
          ),
          { params: Promise.resolve({ waveId: liveWaveId }) }
        ),
      ]);

      assert.equal(r1.status, 200);
      assert.equal(r2.status, 409);
      const r2Json = (await r2.json()) as { error: { code: string } };
      assert.equal(r2Json.error.code, "TRANSITION_IN_PROGRESS");
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it("rejects all out-of-order transitions and partial eco-pouch sealing with 409", async () => {
    // OPEN -> DISPATCHED
    const openToDispatch = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2230/transition",
        { action: "DISPATCH", overrideSealCheck: true }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2230" }) }
    );
    assert.equal(openToDispatch.status, 409);

    // OPEN -> RACK_DROPPED
    const openToDrop = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2230/transition",
        { action: "RACK_DROP" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2230" }) }
    );
    assert.equal(openToDrop.status, 409);

    // LOCKED -> RACK_DROPPED
    const lockedToDrop = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "RACK_DROP" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(lockedToDrop.status, 409);

    // Partial seal (3/4) blocks DISPATCH
    await sealPost(
      makeJsonRequest("http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/seal", {
        orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103"],
        sealed: true,
      }),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    const partialDispatch = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "DISPATCH" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(partialDispatch.status, 409);

    // Seal 4/4 -> DISPATCH -> RACK_DROP -> RACK_DROPPED -> DISPATCH / LOCK rejected
    await sealPost(
      makeJsonRequest("http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/seal", {
        orderId: "ORD-B-104",
        sealed: true,
      }),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    const okDispatch = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "DISPATCH" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(okDispatch.status, 200);

    const okDrop = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "RACK_DROP" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(okDrop.status, 200);

    const droppedToDispatch = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "DISPATCH", overrideSealCheck: true }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(droppedToDispatch.status, 409);

    const droppedToLock = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        { action: "LOCK" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(droppedToLock.status, 409);
  });

  it("blocks LOCK on 2-order wave (< minBatch 3) with 409 INSUFFICIENT_ORDERS", async () => {
    const liveWaveId = "WAVE-HOSTEL-B-20261220-2030";
    const windowDate = "2026-12-20";
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const sendJson = (status: number, data: unknown) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      };
      if (req.method === "GET" && url.pathname === "/health") return sendJson(200, { status: "ok" });
      if (req.method === "GET" && url.pathname === "/sites") return sendJson(200, { sites: CAMPUS_SITES });
      if (req.method === "GET" && url.pathname === "/catalog") {
        return sendJson(200, { restaurants: WAVE_PARTNER_RESTAURANTS, instamartNightDropSkus: INSTAMART_NIGHT_DROP_SKUS });
      }
      if (req.method === "GET" && url.pathname === "/mess/credits/STU-101") {
        return sendJson(200, { studentId: "STU-101", monthKey: "2026-12", availableBalanceInr: 0, redeemedBalanceInr: 0, expiredBalanceInr: 0, skipsUsedThisMonth: 0, skipsRemainingThisMonth: 15, credits: [] });
      }
      const activeMatch = url.pathname.match(/^\/waves\/([^/]+)\/active$/);
      if (req.method === "GET" && activeMatch) {
        const siteId = decodeURIComponent(activeMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.siteId === siteId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          site,
          rackAvailability: { total: 24, available: 24, assigned: 0, dropped: 0, unlocked: 0, expired: 0 },
          evaluatedAt: `${windowDate}T20:15:00.000+05:30`,
          activeWaves: siteId === "SITE-HOSTEL-B" ? [{
            waveId: liveWaveId, siteId: "SITE-HOSTEL-B", windowTime: "20:30", status: "OPEN",
            ordersCount: 2, minBatch: 3, targetBatch: 4.5, restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: {}, windowDate, closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            secondsToClose: 300, secondsToNudge: 0, nudgeRequired: false, neededForUnlock: 1,
            batchMultiplier: 2, fallbackReason: null, clusterDistanceKm: 0,
          }] : [],
        });
      }
      const rackMatch = url.pathname.match(/^\/racks\/([^/]+)$/);
      if (req.method === "GET" && rackMatch) {
        const rackId = decodeURIComponent(rackMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.gateRackId === rackId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          rackId, site,
          capacity: { total: 24, available: 24, assigned: 0, dropped: 0, unlocked: 0, expired: 0 },
          pickupWindowMinutes: 15,
          cubbies: [],
        });
      }
      if (req.method === "GET" && url.pathname === `/waves/${liveWaveId}`) {
        return sendJson(200, {
          wave: {
            waveId: liveWaveId, siteId: "SITE-HOSTEL-B", windowTime: "20:30", status: "OPEN",
            ordersCount: 2, minBatch: 3, targetBatch: 4.5, restaurantIds: ["REST-EATRIGHT-01"], cubbyAssignments: {},
          },
          metadata: {
            windowDate, closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            createdAt: `${windowDate}T20:10:00.000+05:30`, updatedAt: `${windowDate}T20:15:00.000+05:30`,
            lockedAt: null, dispatchedAt: null, riderId: null, fallbackReason: null, clusterDistanceKm: 0,
          },
          orders: ["1", "2"].map((n) => ({
            orderId: `ORD-${n}`, waveId: liveWaveId, siteId: "SITE-HOSTEL-B",
            studentId: `STU-10${n}`, studentName: `Student ${n}`, roomNumber: `B-10${n}`,
            restaurantId: "REST-EATRIGHT-01",
            items: [{ itemId: "ITEM-ER-01", name: "Bowl", quantity: 1, unitPriceInr: 149 }],
            instamartItems: [], pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
            routing: "WAVE", joinedAt: `${windowDate}T20:12:00.000+05:30`,
          })),
          events: [],
          clusterAnalysis: { winningCluster: null, candidateClusters: [] },
        });
      }
      return sendJson(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    });

    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const port = (server.address() as AddressInfo).port;
    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      resetOpsStore();

      await bootstrapGet(new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B"));
      const lockRes = await transitionPost(
        makeJsonRequest(`http://localhost:3001/api/ops/waves/${liveWaveId}/transition`, { action: "LOCK" }),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(lockRes.status, 409);
      const json = (await lockRes.json()) as { error: { code: string } };
      assert.equal(json.error.code, "INSUFFICIENT_ORDERS");
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});

describe("Gate 2 Challenger: QR & Seal Token Parsing", () => {
  it("handles whitespace, malformed URIs, empty payloads, and forged CPSEAL on assigned wave", async () => {
    const cases: Array<[string, string, number]> = [
      ["whitespace+lowercase", "  rack-b-01  ", 200],
      ["unlock uri valid", "campus-pulse://unlock?rackId=RACK-B-01&cubbyId=1A", 200],
      ["unlock uri mismatch", "campus-pulse://unlock?rackId=RACK-A-01&cubbyId=1A", 403],
      ["malformed uri missing rack", "campus-pulse://rack/", 400],
      ["malformed uri bad host", "campus-pulse://unknown/RACK-B-01", 400],
      ["malformed unlock missing rackId", "campus-pulse://unlock?cubbyId=1A", 400],
      ["whitespace empty", "   ", 400],
      ["cpseal bad base64 json", "CPSEAL.bm90LWpzb24.SIG", 400],
      ["cpseal null payload", `CPSEAL.${Buffer.from("null").toString("base64url")}.SIG`, 400],
      ["cpseal numeric rackId", `CPSEAL.${Buffer.from(JSON.stringify({ rackId: 123 })).toString("base64url")}.SIG`, 400],
      ["forged cpseal on assigned wave", `CPSEAL.${Buffer.from(JSON.stringify({ rackId: "RACK-B-01" })).toString("base64url")}.FORGED_SIG`, 403],
    ];

    for (const [label, scannedCode, expected] of cases) {
      const res = await verifyQrPost(
        makeJsonRequest("http://localhost:3001/api/ops/rider/verify-qr", {
          waveId: "WAVE-HOSTEL-B-2030",
          expectedRackId: "RACK-B-01",
          scannedCode,
        })
      );
      assert.equal(res.status, expected, `Case '${label}' expected ${expected}, got ${res.status}`);
    }
  });

  it("BUG REGRESSION: rejects forged CPSEAL tokens even on unassigned/OPEN waves (WAVE-HOSTEL-B-2230)", async () => {
    const forgedToken = `CPSEAL.${Buffer.from(JSON.stringify({ rackId: "RACK-B-01" })).toString("base64url")}.FORGED_SIG`;
    const res = await verifyQrPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/verify-qr", {
        waveId: "WAVE-HOSTEL-B-2230",
        expectedRackId: "RACK-B-01",
        scannedCode: forgedToken,
      })
    );
    assert.equal(res.status, 403);
  });

  it("BUG REGRESSION: handles uppercase host in campus-pulse:// QR URI (CAMPUS-PULSE://RACK/RACK-B-01)", async () => {
    const res = await verifyQrPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/verify-qr", {
        waveId: "WAVE-HOSTEL-B-2030",
        expectedRackId: "RACK-B-01",
        scannedCode: "CAMPUS-PULSE://RACK/RACK-B-01",
      })
    );
    assert.equal(res.status, 200);
  });
});

describe("Gate 2 Challenger: Upload Proof Hardening", () => {
  it("rejects spoofed MIME, truncated WebP/JPEG/PNG, missing/non-Blob file, and invalid JSON mode; accepts exact 5MB", async () => {
    const spoofedJpeg = await uploadProofPost(
      makeUploadFormRequest(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), "spoof.jpg", "image/jpeg")
    );
    assert.equal(spoofedJpeg.status, 400);

    const truncWebp = await uploadProofPost(
      makeUploadFormRequest(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45]), "short.webp", "image/webp")
    );
    assert.equal(truncWebp.status, 400);

    const truncJpeg = await uploadProofPost(
      makeUploadFormRequest(new Uint8Array([0xff, 0xd8]), "short.jpg", "image/jpeg")
    );
    assert.equal(truncJpeg.status, 400);

    const truncPng = await uploadProofPost(
      makeUploadFormRequest(new Uint8Array([0x89, 0x50, 0x4e]), "short.png", "image/png")
    );
    assert.equal(truncPng.status, 400);

    const missingField = await uploadProofPost(
      makeUploadFormRequest(null, "none.jpg", "image/jpeg")
    );
    assert.equal(missingField.status, 400);

    const stringFieldForm = new FormData();
    stringFieldForm.append("file", "not-a-blob");
    const stringField = await uploadProofPost(
      new Request("http://localhost:3001/api/ops/rider/upload-proof", {
        method: "POST",
        body: stringFieldForm,
      })
    );
    assert.equal(stringField.status, 400);

    const invalidJsonMode = await uploadProofPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/upload-proof", {
        mode: "webcam",
      })
    );
    assert.equal(invalidJsonMode.status, 400);

    const exact5Mb = new Uint8Array(5 * 1024 * 1024);
    exact5Mb[0] = 0xff;
    exact5Mb[1] = 0xd8;
    exact5Mb[2] = 0xff;
    const ok5Mb = await uploadProofPost(
      makeUploadFormRequest(exact5Mb, "exact5mb.jpg", "image/jpeg")
    );
    assert.equal(ok5Mb.status, 200);
  });
});

describe("Gate 2 Challenger: Live/Fallback Resilience", () => {
  it("falls back to DEGRADED_FALLBACK on Port 4001 timeout and HTTP 500 mid-transition", async () => {
    const liveWaveId = "WAVE-HOSTEL-B-20261220-2030";
    const windowDate = "2026-12-20";
    let failMode: "none" | "timeout" | "http500" = "none";

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (failMode === "timeout") {
        await new Promise((r) => setTimeout(r, 600));
      }
      const sendJson = (status: number, data: unknown) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      };
      if (failMode === "http500") {
        return sendJson(500, { error: { code: "INTERNAL_ERROR", message: "Simulated 500" } });
      }
      if (req.method === "GET" && url.pathname === "/health") return sendJson(200, { status: "ok" });
      if (req.method === "GET" && url.pathname === "/sites") return sendJson(200, { sites: CAMPUS_SITES });
      if (req.method === "GET" && url.pathname === "/catalog") {
        return sendJson(200, { restaurants: WAVE_PARTNER_RESTAURANTS, instamartNightDropSkus: INSTAMART_NIGHT_DROP_SKUS });
      }
      if (req.method === "GET" && url.pathname === "/mess/credits/STU-101") {
        return sendJson(200, { studentId: "STU-101", monthKey: "2026-12", availableBalanceInr: 0, redeemedBalanceInr: 0, expiredBalanceInr: 0, skipsUsedThisMonth: 0, skipsRemainingThisMonth: 15, credits: [] });
      }
      const activeMatch = url.pathname.match(/^\/waves\/([^/]+)\/active$/);
      if (req.method === "GET" && activeMatch) {
        const siteId = decodeURIComponent(activeMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.siteId === siteId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          site,
          rackAvailability: { total: 24, available: 21, assigned: 3, dropped: 0, unlocked: 0, expired: 0 },
          evaluatedAt: `${windowDate}T20:20:00.000+05:30`,
          activeWaves: siteId === "SITE-HOSTEL-B" ? [{
            waveId: liveWaveId, siteId: "SITE-HOSTEL-B", windowTime: "20:30", status: "LOCKED",
            ordersCount: 3, minBatch: 3, targetBatch: 4.5, restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: {}, windowDate, closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            secondsToClose: 300, secondsToNudge: 0, nudgeRequired: false, neededForUnlock: 0,
            batchMultiplier: 3, fallbackReason: null, clusterDistanceKm: 0,
          }] : [],
        });
      }
      const rackMatch = url.pathname.match(/^\/racks\/([^/]+)$/);
      if (req.method === "GET" && rackMatch) {
        const rackId = decodeURIComponent(rackMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.gateRackId === rackId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          rackId, site,
          capacity: { total: 24, available: 24, assigned: 0, dropped: 0, unlocked: 0, expired: 0 },
          pickupWindowMinutes: 15,
          cubbies: [],
        });
      }
      if (req.method === "GET" && url.pathname === `/waves/${liveWaveId}`) {
        return sendJson(200, {
          wave: {
            waveId: liveWaveId, siteId: "SITE-HOSTEL-B", windowTime: "20:30", status: "LOCKED",
            ordersCount: 3, minBatch: 3, targetBatch: 4.5, restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: { "ORD-1": "1A", "ORD-2": "1B", "ORD-3": "1C" },
          },
          metadata: {
            windowDate, closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            createdAt: `${windowDate}T20:10:00.000+05:30`, updatedAt: `${windowDate}T20:20:00.000+05:30`,
            lockedAt: `${windowDate}T20:20:00.000+05:30`, dispatchedAt: null, riderId: null,
            fallbackReason: null, clusterDistanceKm: 0,
          },
          orders: ["1", "2", "3"].map((n) => ({
            orderId: `ORD-${n}`, waveId: liveWaveId, siteId: "SITE-HOSTEL-B",
            studentId: `STU-10${n}`, studentName: `Student ${n}`, roomNumber: `B-10${n}`,
            restaurantId: "REST-EATRIGHT-01",
            items: [{ itemId: "ITEM-ER-01", name: "Bowl", quantity: 1, unitPriceInr: 149 }],
            instamartItems: [], pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
            routing: "WAVE", cubbyId: `1${String.fromCharCode(64 + Number(n))}`,
            joinedAt: `${windowDate}T20:12:00.000+05:30`,
          })),
          events: [],
          clusterAnalysis: { winningCluster: null, candidateClusters: [] },
        });
      }
      return sendJson(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    });

    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const port = (server.address() as AddressInfo).port;

    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      process.env.UPSTREAM_TIMEOUT_MS = "200";
      resetOpsStore();

      await bootstrapGet(new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B"));

      // 1. Mid-transition HTTP 500 -> degrades gracefully and completes DISPATCH locally
      failMode = "http500";
      const dispatch500 = await transitionPost(
        makeJsonRequest(`http://localhost:3001/api/ops/waves/${liveWaveId}/transition`, {
          action: "DISPATCH",
          overrideSealCheck: true,
        }),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dispatch500.status, 200);
      const dispatchJson = (await dispatch500.json()) as { connectionStatus: string; wave: { wave: { status: string } } };
      assert.equal(dispatchJson.connectionStatus, "DEGRADED_FALLBACK");
      assert.equal(dispatchJson.wave.wave.status, "DISPATCHED");

      // 2. Timeout during RACK_DROP -> degrades gracefully and completes locally
      failMode = "timeout";
      const dropTimeout = await transitionPost(
        makeJsonRequest(`http://localhost:3001/api/ops/waves/${liveWaveId}/transition`, {
          action: "RACK_DROP",
        }),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dropTimeout.status, 200);
      const dropJson = (await dropTimeout.json()) as { connectionStatus: string; fallbackReason: string | null; wave: { wave: { status: string } } };
      assert.equal(dropJson.connectionStatus, "DEGRADED_FALLBACK");
      assert.match(dropJson.fallbackReason ?? "", /timed out/i);
      assert.equal(dropJson.wave.wave.status, "RACK_DROPPED");
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it("BUG REGRESSION: bootstrapOps handles HTTP 200 empty/non-JSON /health without throwing TypeError", async () => {
    const server = createServer((_req: IncomingMessage, res: ServerResponse) => {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end("");
    });

    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const port = (server.address() as AddressInfo).port;
    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      resetOpsStore();

      const res = await bootstrapGet(
        new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
      );
      assert.equal(res.status, 200);
      const json = (await res.json()) as { connectionStatus: string };
      assert.equal(json.connectionStatus, "DEGRADED_FALLBACK");
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});

describe("Gate 2 Challenger: Contract, Pricing Invariants & Divide-by-Zero Safety", () => {
  it("matches all @campus-pulse/contracts pricing/economics invariants and stays finite on empty inputs", () => {
    const rider = createInitialRiderEarnings();
    assert.equal(rider.campusPulse.netHourlyInr, 102.9);
    assert.equal(rider.campusPulse.upliftPercent, 37.1);
    assert.equal(rider.campusPulse.waitMinutesPerOrder, 1.1);
    assert.equal(rider.campusPulse.waitReductionPercent, 90);
    assert.equal(rider.soloBaseline.netHourlyInr, 75);
    assert.equal(rider.corridorMaxDistanceKm, WAVE_RULES.maxKitchenDistanceKm);
    assert.equal(rider.targetBatchBags, WAVE_RULES.targetBatch);

    const mess = createInitialMessSkipLedger(new Date(), []);
    assert.equal(mess.rules.contractorGainInr, MESS_SKIP_RULES.contractorGainInr);
    assert.equal(mess.rules.messSavedInr, MESS_SKIP_RULES.messSavedInr);
    assert.equal(mess.rules.messFundContributionInr, MESS_SKIP_RULES.messFundContributionInr);
    assert.equal(mess.rules.brandCoFundInr, MESS_SKIP_RULES.brandCoFundInr);
    assert.equal(mess.rules.studentCreditInr, MESS_SKIP_RULES.studentCreditInr);
    assert.equal(mess.totalContractorProfitDailyInr, mess.dailyTotalHeadcount * 35);

    const pricing = calculateWavePricing({ foodSubtotalInr: 149, instamartSubtotalInr: 108, mode: "WAVE", ordersCount: 1 });
    assert.equal(pricing.deliveryFeeInr, PRICING_RULES.waveDeliveryFeeInr);
    assert.equal(pricing.packagingFeeInr, PRICING_RULES.wavePackagingFeeInr);
    assert.equal(pricing.flatCampusFeeInr, PRICING_RULES.flatCampusFeeInr);
    assert.equal(pricing.dineCashEarnedInr, PRICING_RULES.dineCashEarnedPerOrderInr);
    assert.equal(pricing.instamartMinCartSatisfied, true);

    const emptyEatRight = createEatRightWellnessMetrics([]);
    assert.equal(Number.isFinite(emptyEatRight.avgEatRightScore), true);
    assert.equal(Number.isFinite(emptyEatRight.avgProteinGramsPerOrder), true);
    assert.equal(Number.isFinite(emptyEatRight.healthyAnd99AdoptionPercent), true);

    const emptyGate = createGateCongestionMetrics({});
    assert.equal(emptyGate.headlineBikeReductionPercent, 78);

    const emptySponsor = buildSponsorCapexSummary([]);
    assert.equal(emptySponsor.rackCapexTargetInr, 50000);
    assert.equal(emptySponsor.capexRecoveryPercent, 0);
  });
});
