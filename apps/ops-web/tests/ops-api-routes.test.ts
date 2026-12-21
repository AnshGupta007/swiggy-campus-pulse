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
import { POST as sponsorSlotPost } from "../src/app/api/ops/admin/sponsor-slot/route";
import { GET as bootstrapGet } from "../src/app/api/ops/bootstrap/route";
import { POST as resetPost } from "../src/app/api/ops/reset/route";
import { POST as uploadProofPost } from "../src/app/api/ops/rider/upload-proof/route";
import { POST as verifyQrPost } from "../src/app/api/ops/rider/verify-qr/route";
import { POST as sealPost } from "../src/app/api/ops/waves/[waveId]/seal/route";
import { POST as transitionPost } from "../src/app/api/ops/waves/[waveId]/transition/route";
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

function makeJsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeUploadFormRequest(
  bytes: Uint8Array,
  filename: string,
  mimeType: string,
  waveId?: string
): Request {
  const form = new FormData();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  form.append("file", blob, filename);
  if (waveId) form.append("waveId", waveId);
  return new Request("http://localhost:3001/api/ops/rider/upload-proof", {
    method: "POST",
    body: form,
  });
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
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

describe("Next.js App Router BFF handlers (standalone mode)", () => {
  it("executes bootstrap -> seal -> transition -> verify-qr -> sponsor-slot -> reset", async () => {
    const bootRes = await bootstrapGet(
      new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
    );
    assert.equal(bootRes.status, 200);
    const bootJson = (await bootRes.json()) as {
      connectionStatus: string;
      selectedSiteId: string;
    };
    assert.equal(bootJson.connectionStatus, "STANDALONE_MOCK");
    assert.equal(bootJson.selectedSiteId, "SITE-HOSTEL-B");

    const sealRes = await sealPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/seal",
        "POST",
        {
          orderIds: ["ORD-B-101", "ORD-B-102", "ORD-B-103", "ORD-B-104"],
          sealed: true,
        }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(sealRes.status, 200);

    const dispatchRes = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        "POST",
        { action: "DISPATCH", riderId: "RIDER-CAMPUS-01" }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(dispatchRes.status, 200);
    const dispatchJson = (await dispatchRes.json()) as {
      wave: { wave: { status: string } };
    };
    assert.equal(dispatchJson.wave.wave.status, "DISPATCHED");

    const badQrRes = await verifyQrPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/verify-qr", "POST", {
        waveId: "WAVE-HOSTEL-B-2030",
        expectedRackId: "RACK-B-01",
        scannedCode: "RACK-A-01",
      })
    );
    assert.equal(badQrRes.status, 403);

    const okQrRes = await verifyQrPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/verify-qr", "POST", {
        waveId: "WAVE-HOSTEL-B-2030",
        expectedRackId: "RACK-B-01",
        scannedCode: "campus-pulse://rack/RACK-B-01",
      })
    );
    assert.equal(okQrRes.status, 200);

    const dropRes = await transitionPost(
      makeJsonRequest(
        "http://localhost:3001/api/ops/waves/WAVE-HOSTEL-B-2030/transition",
        "POST",
        {
          action: "RACK_DROP",
          riderId: "RIDER-CAMPUS-01",
          remoteDropPhotoUrl: "http://localhost:3001/images/seal-proof-4b.jpg",
        }
      ),
      { params: Promise.resolve({ waveId: "WAVE-HOSTEL-B-2030" }) }
    );
    assert.equal(dropRes.status, 200);
    const dropJson = (await dropRes.json()) as {
      wave: { wave: { status: string } };
    };
    assert.equal(dropJson.wave.wave.status, "RACK_DROPPED");

    const sponsorRes = await sponsorSlotPost(
      makeJsonRequest("http://localhost:3001/api/ops/admin/sponsor-slot", "POST", {
        slotId: "WRAP-PG-EXT",
        status: "ACTIVE",
        brandName: "Red Bull Campus Drop",
      })
    );
    assert.equal(sponsorRes.status, 200);
    const sponsorJson = (await sponsorRes.json()) as {
      sponsorCapex: { activeSlotCount: number };
    };
    assert.equal(sponsorJson.sponsorCapex.activeSlotCount, 4);

    const resetRes = await resetPost();
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as {
      sponsorCapex: { activeSlotCount: number };
    };
    assert.equal(resetJson.sponsorCapex.activeSlotCount, 3);
  });
});

describe("upload-proof validation and mock-camera behavior", () => {
  it("accepts valid JPEG, PNG, and WebP magic bytes", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpegRes = await uploadProofPost(
      makeUploadFormRequest(jpeg, "proof.jpg", "image/jpeg", "WAVE-HOSTEL-B-2030")
    );
    assert.equal(jpegRes.status, 200);
    const jpegJson = (await jpegRes.json()) as {
      previewUrl: string;
      remoteDropPhotoUrl: string;
      mimeType: string;
    };
    assert.match(jpegJson.previewUrl, /^data:image\/jpeg;base64,/);
    assert.match(jpegJson.remoteDropPhotoUrl, /^https?:\/\//);
    assert.equal(jpegJson.mimeType, "image/jpeg");

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngRes = await uploadProofPost(
      makeUploadFormRequest(png, "proof.png", "image/png")
    );
    assert.equal(pngRes.status, 200);
    const pngJson = (await pngRes.json()) as { mimeType: string };
    assert.equal(pngJson.mimeType, "image/png");

    // RIFF + size + WEBP (12+ bytes)
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const webpRes = await uploadProofPost(
      makeUploadFormRequest(webp, "proof.webp", "image/webp")
    );
    assert.equal(webpRes.status, 200);
    const webpJson = (await webpRes.json()) as { mimeType: string };
    assert.equal(webpJson.mimeType, "image/webp");
  });

  it("rejects RIFF without WEBP, invalid MIME, 0-byte empty file, and > 5MB file", async () => {
    const riffNotWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x41, 0x56, 0x49, 0x20,
    ]);
    const badWebpRes = await uploadProofPost(
      makeUploadFormRequest(riffNotWebp, "fake.webp", "image/webp")
    );
    assert.equal(badWebpRes.status, 400);
    const badWebpJson = (await badWebpRes.json()) as { error: { code: string } };
    assert.equal(badWebpJson.error.code, "INVALID_IMAGE_MAGIC_BYTES");

    const pdfRes = await uploadProofPost(
      makeUploadFormRequest(
        new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        "doc.pdf",
        "application/pdf"
      )
    );
    assert.equal(pdfRes.status, 400);
    const pdfJson = (await pdfRes.json()) as { error: { code: string } };
    assert.equal(pdfJson.error.code, "UNSUPPORTED_MEDIA_TYPE");

    const emptyRes = await uploadProofPost(
      makeUploadFormRequest(new Uint8Array([]), "empty.jpg", "image/jpeg")
    );
    assert.equal(emptyRes.status, 400);
    const emptyJson = (await emptyRes.json()) as { error: { code: string } };
    assert.equal(emptyJson.error.code, "EMPTY_PROOF_FILE");

    const over5Mb = new Uint8Array(5 * 1024 * 1024 + 1);
    over5Mb[0] = 0xff;
    over5Mb[1] = 0xd8;
    over5Mb[2] = 0xff;
    const bigRes = await uploadProofPost(
      makeUploadFormRequest(over5Mb, "huge.jpg", "image/jpeg")
    );
    assert.equal(bigRes.status, 413);
    const bigJson = (await bigRes.json()) as { error: { code: string } };
    assert.equal(bigJson.error.code, "FILE_TOO_LARGE");
  });

  it("handles JSON mock-camera capture returning previewUrl and compact http(s) remoteDropPhotoUrl", async () => {
    const res = await uploadProofPost(
      makeJsonRequest("http://localhost:3001/api/ops/rider/upload-proof", "POST", {
        mode: "mock-camera",
        waveId: "WAVE-HOSTEL-B-2030",
        cubbyId: "1A",
      })
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      mode: string;
      previewUrl: string;
      remoteDropPhotoUrl: string;
      mimeType: string;
    };
    assert.equal(json.mode, "mock-camera");
    assert.equal(json.previewUrl, "/images/seal-proof-4b.jpg");
    assert.match(json.remoteDropPhotoUrl, /^https?:\/\//);
    assert.equal(json.mimeType, "image/jpeg");
  });
});

describe("Port 4001 mock server integration, live sync, and DEGRADED_FALLBACK", () => {
  it("hydrates LIVE_WAVE_ENGINE, anchors windowDate on SEED_DEMO_ORDERS, strips base64 on RACK_DROP, and handles mid-session outage vs 409", async () => {
    const liveWaveId = "WAVE-HOSTEL-B-20261220-2030";
    const windowDate = "2026-12-20";
    let waveStatus: "OPEN" | "LOCKED" | "DISPATCHED" | "RACK_DROPPED" = "OPEN";
    const joinedPayloads: Record<string, unknown>[] = [];
    const rackAssignPayloads: Record<string, unknown>[] = [];
    let force409OnNextDispatch = false;

    const liveOrders = [
      {
        orderId: "ORD-LIVE-1",
        waveId: liveWaveId,
        siteId: "SITE-HOSTEL-B",
        studentId: "STU-101",
        studentName: "Aarav Mehta",
        roomNumber: "B-314",
        restaurantId: "REST-EATRIGHT-01",
        items: [
          {
            itemId: "ITEM-ER-01",
            name: "Paneer Tikka Millet Bowl",
            quantity: 1,
            unitPriceInr: 149,
          },
        ],
        instamartItems: [],
        pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
        routing: "WAVE" as const,
        joinedAt: `${windowDate}T20:10:00.000+05:30`,
      },
      {
        orderId: "ORD-LIVE-2",
        waveId: liveWaveId,
        siteId: "SITE-HOSTEL-B",
        studentId: "STU-102",
        studentName: "Priya Nair",
        roomNumber: "B-316",
        restaurantId: "REST-99STORE-01",
        items: [
          {
            itemId: "ITEM-99-01",
            name: "Dal Tadka + 3 Phulka Combo",
            quantity: 1,
            unitPriceInr: 99,
          },
        ],
        instamartItems: [],
        pricing: calculateWavePricing({ foodSubtotalInr: 99, mode: "WAVE" }),
        routing: "WAVE" as const,
        joinedAt: `${windowDate}T20:12:00.000+05:30`,
      },
    ];

    const cubbiesByRack = new Map<string, ReturnType<typeof generateRackCubbyIds>[number]>();
    void cubbiesByRack;
    const rackCubbiesByRackId = Object.fromEntries(
      CAMPUS_SITES.map((site) => [
        site.gateRackId,
        generateRackCubbyIds(site.totalCubbies, 4).map((cubbyId) => ({
          rackId: site.gateRackId,
          cubbyId,
          status: "AVAILABLE" as "AVAILABLE" | "ASSIGNED" | "DROPPED",
          waveId: null as string | null,
          orderId: null as string | null,
          studentId: null as string | null,
          qrSealToken: null as string | null,
          qrUnlockPayload: null as string | null,
          otp: null as string | null,
          riderId: null as string | null,
          dropPhotoUrl: null as string | null,
          tamperSealVerified: false,
          assignedAt: null as string | null,
          droppedAt: null as string | null,
          pickupDeadlineAt: null as string | null,
          unlockedAt: null as string | null,
        })),
      ])
    );

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const sendJson = (status: number, data: unknown) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      };

      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(200, {
          status: "ok",
          service: "wave-engine",
          mode: "mock",
          store: "memory",
          uptimeSeconds: 12,
          timestamp: `${windowDate}T20:15:00.000+05:30`,
        });
      }

      if (req.method === "GET" && url.pathname === "/sites") {
        return sendJson(200, { sites: CAMPUS_SITES });
      }

      if (req.method === "GET" && url.pathname === "/catalog") {
        return sendJson(200, {
          pricingRules: PRICING_RULES,
          waveRules: WAVE_RULES,
          messSkipRules: MESS_SKIP_RULES,
          restaurants: WAVE_PARTNER_RESTAURANTS,
          instamartNightDropSkus: INSTAMART_NIGHT_DROP_SKUS,
        });
      }

      const activeMatch = url.pathname.match(/^\/waves\/([^/]+)\/active$/);
      if (req.method === "GET" && activeMatch) {
        const siteId = decodeURIComponent(activeMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.siteId === siteId) ?? CAMPUS_SITES[0]!;
        return sendJson(200, {
          site,
          rackAvailability: {
            total: 24,
            available: 24,
            assigned: 0,
            dropped: 0,
            unlocked: 0,
            expired: 0,
          },
          evaluatedAt: `${windowDate}T20:15:00.000+05:30`,
          activeWaves:
            siteId === "SITE-HOSTEL-B"
              ? [
                  {
                    waveId: liveWaveId,
                    siteId: "SITE-HOSTEL-B",
                    windowTime: "20:30",
                    status: waveStatus,
                    ordersCount: liveOrders.length,
                    minBatch: WAVE_RULES.minBatch,
                    targetBatch: WAVE_RULES.targetBatch,
                    restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
                    cubbyAssignments: {},
                    windowDate,
                    closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
                    secondsToClose: 600,
                    secondsToNudge: 300,
                    nudgeRequired: false,
                    neededForUnlock: Math.max(0, 3 - liveOrders.length),
                    batchMultiplier: 1,
                    fallbackReason: null,
                    clusterDistanceKm: 0.38,
                  },
                ]
              : [],
        });
      }

      if (req.method === "GET" && url.pathname === `/waves/${liveWaveId}`) {
        const cubbyAssignments: Record<string, string> = {};
        for (const o of liveOrders) {
          if ("cubbyId" in o && typeof o.cubbyId === "string") {
            cubbyAssignments[o.orderId] = o.cubbyId;
          }
        }
        return sendJson(200, {
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: waveStatus,
            ordersCount: liveOrders.length,
            minBatch: WAVE_RULES.minBatch,
            targetBatch: WAVE_RULES.targetBatch,
            restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
            cubbyAssignments,
          },
          metadata: {
            windowDate,
            closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            createdAt: `${windowDate}T20:10:00.000+05:30`,
            updatedAt: `${windowDate}T20:15:00.000+05:30`,
            lockedAt: waveStatus === "OPEN" ? null : `${windowDate}T20:20:00.000+05:30`,
            dispatchedAt:
              waveStatus === "DISPATCHED" || waveStatus === "RACK_DROPPED"
                ? `${windowDate}T20:25:00.000+05:30`
                : null,
            riderId: "RIDER-CAMPUS-01",
            fallbackReason: null,
            clusterDistanceKm: 0.38,
          },
          orders: liveOrders,
          events: [],
          clusterAnalysis: { winningCluster: null, candidateClusters: [] },
        });
      }

      if (req.method === "POST" && url.pathname === "/waves/join") {
        const body = await readJsonBody(req);
        joinedPayloads.push(body);
        const newOrder = {
          orderId: `ORD-LIVE-${liveOrders.length + 1}`,
          waveId: liveWaveId,
          siteId: "SITE-HOSTEL-B",
          studentId: String(body.studentId ?? "STU-103"),
          studentName: String(body.studentName ?? "Demo Student"),
          roomNumber: String(body.roomNumber ?? "B-208"),
          restaurantId: String(body.restaurantId ?? "REST-EATRIGHT-01"),
          items: body.items as typeof liveOrders[number]["items"],
          instamartItems: [],
          pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
          routing: "WAVE" as const,
          joinedAt: String(body.joinedAt ?? `${windowDate}T20:30:00.000+05:30`),
        };
        liveOrders.push(newOrder);
        return sendJson(201, {
          createdWave: false,
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: waveStatus,
            ordersCount: liveOrders.length,
            minBatch: WAVE_RULES.minBatch,
            targetBatch: WAVE_RULES.targetBatch,
            restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
            cubbyAssignments: {},
          },
          order: newOrder,
        });
      }

      if (req.method === "POST" && url.pathname === `/waves/${liveWaveId}/evaluate`) {
        waveStatus = "LOCKED";
        const rackCubbies = rackCubbiesByRackId["RACK-B-01"]!;
        liveOrders.forEach((order, idx) => {
          const slot = rackCubbies[idx]!;
          (order as { cubbyId?: string }).cubbyId = slot.cubbyId;
          slot.status = "ASSIGNED";
          slot.waveId = liveWaveId;
          slot.orderId = order.orderId;
          slot.studentId = order.studentId;
        });
        return sendJson(200, {
          waveId: liveWaveId,
          alreadyEvaluated: false,
          transitioned: true,
          action: "LOCKED",
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: waveStatus,
            ordersCount: liveOrders.length,
            minBatch: WAVE_RULES.minBatch,
            targetBatch: WAVE_RULES.targetBatch,
            restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
            cubbyAssignments: Object.fromEntries(
              liveOrders.map((o) => [o.orderId, (o as { cubbyId?: string }).cubbyId ?? "1A"])
            ),
          },
        });
      }

      if (req.method === "POST" && url.pathname === `/waves/${liveWaveId}/dispatch`) {
        if (force409OnNextDispatch) {
          return sendJson(409, {
            error: {
              code: "WAVE_NOT_LOCKED",
              message: "Upstream 409 domain conflict",
            },
          });
        }
        waveStatus = "DISPATCHED";
        return sendJson(200, {
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: waveStatus,
            ordersCount: liveOrders.length,
            minBatch: WAVE_RULES.minBatch,
            targetBatch: WAVE_RULES.targetBatch,
            restaurantIds: ["REST-EATRIGHT-01", "REST-99STORE-01"],
            cubbyAssignments: {},
          },
          riderId: "RIDER-CAMPUS-01",
          dispatchedAt: `${windowDate}T20:25:00.000+05:30`,
        });
      }

      const rackMatch = url.pathname.match(/^\/racks\/([^/]+)$/);
      if (req.method === "GET" && rackMatch) {
        const rackId = decodeURIComponent(rackMatch[1]!);
        const site = CAMPUS_SITES.find((s) => s.gateRackId === rackId) ?? CAMPUS_SITES[0]!;
        const cubbies = rackCubbiesByRackId[rackId] ?? [];
        return sendJson(200, {
          rackId,
          site,
          capacity: {
            total: cubbies.length,
            available: cubbies.filter((c) => c.status === "AVAILABLE").length,
            assigned: cubbies.filter((c) => c.status === "ASSIGNED").length,
            dropped: cubbies.filter((c) => c.status === "DROPPED").length,
            unlocked: 0,
            expired: 0,
          },
          pickupWindowMinutes: WAVE_RULES.rackPickupWindowMinutes,
          cubbies,
        });
      }

      if (req.method === "POST" && url.pathname === "/racks/RACK-B-01/assign") {
        const body = await readJsonBody(req);
        rackAssignPayloads.push(body);
        waveStatus = "RACK_DROPPED";
        const cubbies = rackCubbiesByRackId["RACK-B-01"]!;
        for (const c of cubbies) {
          if (c.waveId === liveWaveId) {
            c.status = "DROPPED";
            c.dropPhotoUrl = String(body.dropPhotoUrl ?? "");
            c.tamperSealVerified = true;
          }
        }
        return sendJson(201, {
          rackId: "RACK-B-01",
          waveId: liveWaveId,
          assigned: cubbies.filter((c) => c.waveId === liveWaveId),
          cubbyAssignments: {},
          waveStatus: "RACK_DROPPED",
        });
      }

      if (req.method === "GET" && url.pathname === "/mess/credits/STU-101") {
        return sendJson(200, {
          studentId: "STU-101",
          monthKey: "2026-12",
          availableBalanceInr: 45,
          redeemedBalanceInr: 0,
          expiredBalanceInr: 0,
          skipsUsedThisMonth: 1,
          skipsRemainingThisMonth: 14,
          credits: [],
        });
      }

      return sendJson(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const port = (server.address() as AddressInfo).port;

    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      process.env.UPSTREAM_TIMEOUT_MS = "1000";
      resetOpsStore();

      // 1. LIVE_WAVE_ENGINE bootstrap hydration
      const bootRes = await bootstrapGet(
        new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
      );
      assert.equal(bootRes.status, 200);
      const bootJson = (await bootRes.json()) as {
        connectionStatus: string;
        waves: Array<{ wave: { waveId: string; status: string }; orders: unknown[] }>;
      };
      assert.equal(bootJson.connectionStatus, "LIVE_WAVE_ENGINE");
      assert.equal(bootJson.waves.length, 1);
      assert.equal(bootJson.waves[0]?.wave.waveId, liveWaveId);
      assert.equal(bootJson.waves[0]?.orders.length, 2);

      // 2. SEED_DEMO_ORDERS passes windowDate: wave.metadata.windowDate to POST /waves/join
      const seedRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "SEED_DEMO_ORDERS" }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(seedRes.status, 200);
      assert.equal(joinedPayloads.length, 1);
      assert.equal(joinedPayloads[0]?.windowDate, windowDate);
      assert.match(String(joinedPayloads[0]?.joinedAt), /^2026-12-20T/);

      // 3. LOCK -> verify upstream 409 propagates transparently -> DISPATCH
      const lockRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "LOCK" }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(lockRes.status, 200);

      force409OnNextDispatch = true;
      const upstream409Res = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "DISPATCH", overrideSealCheck: true }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(upstream409Res.status, 409);
      const upstream409Json = (await upstream409Res.json()) as {
        error: { code: string };
      };
      assert.equal(upstream409Json.error.code, "WAVE_NOT_LOCKED");

      force409OnNextDispatch = false;
      const dispatchRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "DISPATCH", overrideSealCheck: true }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dispatchRes.status, 200);

      // 4. RACK_DROP sends compact http(s):// dropPhotoUrl (never base64 data: URI)
      const dropRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          {
            action: "RACK_DROP",
            dropProofPreviewUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
          }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dropRes.status, 200);
      assert.equal(rackAssignPayloads.length, 1);
      const sentPhotoUrl = String(rackAssignPayloads[0]?.dropPhotoUrl ?? "");
      assert.match(sentPhotoUrl, /^https?:\/\//);
      assert.equal(sentPhotoUrl.startsWith("data:"), false);

      // 5. Mid-session Port 4001 outage triggers DEGRADED_FALLBACK gracefully without 404/crash
      //    both on bootstrap AND on a mid-session transition while preserving hydrated wave IDs
      await new Promise<void>((resolve) => server.close(() => resolve()));

      const degradedBootRes = await bootstrapGet(
        new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
      );
      assert.equal(degradedBootRes.status, 200);
      const degradedBootJson = (await degradedBootRes.json()) as {
        connectionStatus: string;
        fallbackReason: string | null;
        waves: Array<{ wave: { waveId: string; status: string } }>;
      };
      assert.equal(degradedBootJson.connectionStatus, "DEGRADED_FALLBACK");
      assert.ok(degradedBootJson.fallbackReason);
      assert.equal(
        degradedBootJson.waves.some((w) => w.wave.waveId === liveWaveId),
        true
      );

      // Simulate mid-session outage during an active transition (hydrated wave preserved)
      const guardDuringOutage = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "DISPATCH", overrideSealCheck: true }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(guardDuringOutage.status, 409);
    } finally {
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });

  it("completes a live-hydrated transition in DEGRADED_FALLBACK when Port 4001 drops mid-session", async () => {
    const liveWaveId = "WAVE-HOSTEL-B-20261220-2030";
    const windowDate = "2026-12-20";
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
                    status: "LOCKED",
                    ordersCount: 3,
                    minBatch: WAVE_RULES.minBatch,
                    targetBatch: WAVE_RULES.targetBatch,
                    restaurantIds: ["REST-EATRIGHT-01"],
                    cubbyAssignments: { "ORD-1": "1A", "ORD-2": "1B", "ORD-3": "1C" },
                    windowDate,
                    closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
                    secondsToClose: 300,
                    secondsToNudge: 0,
                    nudgeRequired: false,
                    neededForUnlock: 0,
                    batchMultiplier: 1,
                    fallbackReason: null,
                    clusterDistanceKm: 0.3,
                  },
                ]
              : [],
        });
      }
      if (req.method === "GET" && url.pathname === `/waves/${liveWaveId}`) {
        return sendJson(200, {
          wave: {
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            windowTime: "20:30",
            status: "LOCKED",
            ordersCount: 3,
            minBatch: WAVE_RULES.minBatch,
            targetBatch: WAVE_RULES.targetBatch,
            restaurantIds: ["REST-EATRIGHT-01"],
            cubbyAssignments: { "ORD-1": "1A", "ORD-2": "1B", "ORD-3": "1C" },
          },
          metadata: {
            windowDate,
            closeTimeIso: `${windowDate}T20:30:00.000+05:30`,
            createdAt: `${windowDate}T20:10:00.000+05:30`,
            updatedAt: `${windowDate}T20:20:00.000+05:30`,
            lockedAt: `${windowDate}T20:20:00.000+05:30`,
            dispatchedAt: null,
            riderId: null,
            fallbackReason: null,
            clusterDistanceKm: 0.3,
          },
          orders: ["1A", "1B", "1C"].map((cubbyId, idx) => ({
            orderId: `ORD-${idx + 1}`,
            waveId: liveWaveId,
            siteId: "SITE-HOSTEL-B",
            studentId: `STU-${101 + idx}`,
            studentName: `Student ${idx + 1}`,
            roomNumber: `B-10${idx + 1}`,
            restaurantId: "REST-EATRIGHT-01",
            items: [{ itemId: "ITEM-ER-01", name: "Paneer Tikka Millet Bowl", quantity: 1, unitPriceInr: 149 }],
            instamartItems: [],
            pricing: calculateWavePricing({ foodSubtotalInr: 149, mode: "WAVE" }),
            routing: "WAVE",
            cubbyId,
            joinedAt: `${windowDate}T20:12:00.000+05:30`,
          })),
          events: [],
          clusterAnalysis: { winningCluster: null, candidateClusters: [] },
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
          pickupWindowMinutes: WAVE_RULES.rackPickupWindowMinutes,
          cubbies: generateRackCubbyIds(site.totalCubbies, 4).map((cubbyId) => ({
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
      return sendJson(404, { error: { code: "NOT_FOUND", message: "Not found" } });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const port = (server.address() as AddressInfo).port;

    try {
      process.env.OPS_STANDALONE_ONLY = "false";
      process.env.SWIGGY_MCP_MODE = "live";
      process.env.WAVE_ENGINE_URL = `http://127.0.0.1:${port}`;
      process.env.UPSTREAM_TIMEOUT_MS = "1000";
      resetOpsStore();

      const bootRes = await bootstrapGet(
        new Request("http://localhost:3001/api/ops/bootstrap?siteId=SITE-HOSTEL-B")
      );
      assert.equal(bootRes.status, 200);

      // Kill Port 4001 before DISPATCH + RACK_DROP transitions
      await new Promise<void>((resolve) => server.close(() => resolve()));

      const dispatchRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "DISPATCH", overrideSealCheck: true }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dispatchRes.status, 200);
      const dispatchJson = (await dispatchRes.json()) as {
        connectionStatus: string;
        fallbackReason: string | null;
        wave: { wave: { waveId: string; status: string } };
      };
      assert.equal(dispatchJson.connectionStatus, "DEGRADED_FALLBACK");
      assert.ok(dispatchJson.fallbackReason);
      assert.equal(dispatchJson.wave.wave.waveId, liveWaveId);
      assert.equal(dispatchJson.wave.wave.status, "DISPATCHED");

      const dropRes = await transitionPost(
        makeJsonRequest(
          `http://localhost:3001/api/ops/waves/${liveWaveId}/transition`,
          "POST",
          { action: "RACK_DROP" }
        ),
        { params: Promise.resolve({ waveId: liveWaveId }) }
      );
      assert.equal(dropRes.status, 200);
      const dropJson = (await dropRes.json()) as {
        connectionStatus: string;
        wave: { wave: { status: string } };
      };
      assert.equal(dropJson.connectionStatus, "DEGRADED_FALLBACK");
      assert.equal(dropJson.wave.wave.status, "RACK_DROPPED");
    } finally {
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });
});
