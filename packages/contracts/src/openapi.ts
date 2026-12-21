import {
  BRAND_COLORS,
  MEAL_SLOTS,
  MESS_SKIP_RULES,
  MESS_SKIP_STATUSES,
  PRICING_RULES,
  SITE_TYPES,
  UPI_STATUSES,
  WAVE_RULES,
  WAVE_STATUSES,
} from "./constants.js";

/**
 * OpenAPI 3.1 contract for Swiggy Campus Pulse — Phase 1 (Wave Engine, Thermal Rack & Mess-Skip Ledger).
 * Emitted to packages/contracts/openapi.json during build so Phases 2-5 can consume it directly.
 */
export const CAMPUS_PULSE_OPENAPI = {
  openapi: "3.1.0",
  info: {
    title: "Swiggy Campus Pulse — Wave Engine API",
    version: "0.1.0",
    description:
      "Phase 1 contract-first API for time-synchronized 15-min campus drop-waves, passive QR thermal drop-rack cubby allocation, and the optional Mess-Skip credit booster ledger.",
    "x-brand": BRAND_COLORS,
    "x-pricing-rules": PRICING_RULES,
    "x-wave-rules": WAVE_RULES,
    "x-mess-skip-rules": MESS_SKIP_RULES,
  },
  servers: [
    { url: "http://localhost:4001", description: "Local Phase 1 Wave Engine" },
  ],
  paths: {
    "/health": {
      get: {
        summary: "Service health and SWIGGY_MCP_MODE status",
        responses: {
          "200": {
            description: "Healthy service response",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/HealthResponse" } },
            },
          },
        },
      },
    },
    "/openapi.json": {
      get: {
        summary: "Retrieve the shared OpenAPI 3.1 contract",
        responses: { "200": { description: "OpenAPI 3.1 JSON document" } },
      },
    },
    "/sites": {
      get: {
        summary: "List seeded campus hostels and PG hubs",
        responses: {
          "200": {
            description: "Array of CampusSite records",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sites: {
                      type: "array",
                      items: { $ref: "#/components/schemas/CampusSite" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/catalog": {
      get: {
        summary: "List 99-Store & EatRight Wave Partner menus and Instamart night-drop SKUs",
        responses: { "200": { description: "Catalog of restaurants and night-drop SKUs" } },
      },
    },
    "/waves/join": {
      post: {
        summary: "Join or open a 15-min campus drop-wave window",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/JoinWaveRequest" } },
          },
        },
        responses: {
          "201": { description: "Order joined the wave window" },
          "400": { description: "Invalid request payload or Instamart cart below Rs 99" },
          "404": { description: "Campus site or restaurant not found" },
          "409": { description: "Wave is no longer open for joining" },
        },
      },
    },
    "/waves/{siteId}/active": {
      get: {
        summary: "Get active waves and countdown state for a campus site",
        parameters: [
          { name: "siteId", in: "path", required: true, schema: { type: "string" } },
          { name: "now", in: "query", required: false, schema: { type: "string", format: "date-time" } },
          { name: "includeFallback", in: "query", required: false, schema: { type: "boolean" } },
        ],
        responses: {
          "200": { description: "Active waves and upcoming windows for the site" },
          "404": { description: "Campus site not found" },
        },
      },
    },
    "/waves/{waveId}": {
      get: {
        summary: "Get full detail for a specific wave including orders and emitted events",
        parameters: [{ name: "waveId", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Wave detail" },
          "404": { description: "Wave not found" },
        },
      },
    },
    "/waves/{waveId}/evaluate": {
      post: {
        summary: "Evaluate wave countdown gate (T-5 nudge or T-0 3.0x lock / FALLBACK_ECO)",
        parameters: [{ name: "waveId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: false,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/EvaluateWaveRequest" } },
          },
        },
        responses: {
          "200": { description: "Evaluation result with state transition and emitted events" },
          "404": { description: "Wave not found" },
        },
      },
    },
    "/waves/{waveId}/dispatch": {
      post: {
        summary: "Mark a LOCKED wave as DISPATCHED with an assigned rider",
        parameters: [{ name: "waveId", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Wave transitioned to DISPATCHED" },
          "409": { description: "Wave is not in LOCKED state" },
        },
      },
    },
    "/racks/{rackId}": {
      get: {
        summary: "Inspect thermal drop-rack cubby occupancy",
        parameters: [{ name: "rackId", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Thermal rack grid status" },
          "404": { description: "Rack not found" },
        },
      },
    },
    "/racks/{rackId}/assign": {
      post: {
        summary: "Assign unique QR thermal cubby IDs, generate tamper-evident seal tokens, and log rider drop",
        parameters: [{ name: "rackId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/RackAssignRequest" } },
          },
        },
        responses: {
          "201": { description: "Cubbies assigned and seal tokens generated" },
          "404": { description: "Rack or wave not found" },
          "409": { description: "Insufficient available cubbies on rack" },
        },
      },
    },
    "/racks/{rackId}/unlock": {
      post: {
        summary: "Validate student OTP or tamper-evident QR seal token and unlock cubby within 15 min",
        parameters: [{ name: "rackId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/RackUnlockRequest" } },
          },
        },
        responses: {
          "200": { description: "Cubby unlocked and released" },
          "403": { description: "Invalid OTP, tampered QR seal token, or wrong student" },
          "404": { description: "Rack or cubby not found" },
          "409": { description: "Cubby already unlocked or not occupied" },
          "410": { description: "15-minute pickup window expired" },
        },
      },
    },
    "/mess/skip": {
      post: {
        summary: "Skip an upcoming hostel meal (>=2h prior, <=15/month) and issue Rs 45 liquid CampusCredit",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/MessSkipRequest" } },
          },
        },
        responses: {
          "201": { description: "Mess-Skip credited with Rs 65 -> Rs 35 + Rs 30 + Rs 15 brand co-fund = Rs 45" },
          "400": { description: "Invalid request or PG hub site" },
          "409": { description: "Meal slot already skipped" },
          "422": { description: "Less than 2h before mealtime or 15/month cap reached" },
        },
      },
    },
    "/mess/credits/{studentId}": {
      get: {
        summary: "Retrieve student Mess-Skip wallet balance, monthly cap usage, and ledger entries",
        parameters: [
          { name: "studentId", in: "path", required: true, schema: { type: "string" } },
          { name: "month", in: "query", required: false, schema: { type: "string", example: "2026-12" } },
          { name: "now", in: "query", required: false, schema: { type: "string", format: "date-time" } },
        ],
        responses: { "200": { description: "Student Mess-Skip wallet and ledger" } },
      },
    },
    "/mess/credits/{creditId}/redeem": {
      post: {
        summary: "Mark an active non-expired Mess-Skip credit as REDEEMED",
        parameters: [{ name: "creditId", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Credit redeemed" },
          "404": { description: "Credit not found" },
          "409": { description: "Credit already redeemed" },
          "410": { description: "Credit expired (past 14-day window)" },
        },
      },
    },
  },
  components: {
    schemas: {
      CampusSite: {
        type: "object",
        required: ["siteId", "name", "type", "gateRackId", "totalCubbies", "activeWaveWindows"],
        properties: {
          siteId: { type: "string" },
          name: { type: "string" },
          type: { type: "string", enum: [...SITE_TYPES] },
          gateRackId: { type: "string" },
          totalCubbies: { type: "integer", minimum: 1 },
          activeWaveWindows: { type: "array", items: { type: "string" } },
        },
      },
      WaveOrder: {
        type: "object",
        required: [
          "waveId",
          "siteId",
          "windowTime",
          "status",
          "ordersCount",
          "minBatch",
          "targetBatch",
          "restaurantIds",
          "cubbyAssignments",
        ],
        properties: {
          waveId: { type: "string" },
          siteId: { type: "string" },
          windowTime: { type: "string", example: "20:30" },
          status: { type: "string", enum: [...WAVE_STATUSES] },
          ordersCount: { type: "integer", minimum: 0 },
          minBatch: { type: "integer", const: WAVE_RULES.minBatch },
          targetBatch: { type: "number", const: WAVE_RULES.targetBatch },
          restaurantIds: { type: "array", items: { type: "string" } },
          cubbyAssignments: { type: "object", additionalProperties: { type: "string" } },
        },
      },
      SquadSplitSession: {
        type: "object",
        required: ["splitId", "waveId", "totalAmountInr", "members", "dineCashEarned"],
        properties: {
          splitId: { type: "string" },
          waveId: { type: "string" },
          totalAmountInr: { type: "number" },
          members: {
            type: "array",
            items: {
              type: "object",
              required: ["userId", "name", "items", "shareInr", "upiStatus"],
              properties: {
                userId: { type: "string" },
                name: { type: "string" },
                items: { type: "array", items: { type: "object" } },
                shareInr: { type: "number" },
                upiStatus: { type: "string", enum: [...UPI_STATUSES] },
              },
            },
          },
          dineCashEarned: { type: "number" },
        },
      },
      MessSkipCredit: {
        type: "object",
        required: [
          "studentId",
          "hostelId",
          "mealSlot",
          "skippedAt",
          "messSavedInr",
          "contractorGainInr",
          "studentCreditInr",
          "status",
        ],
        properties: {
          studentId: { type: "string" },
          hostelId: { type: "string" },
          mealSlot: { type: "string", enum: [...MEAL_SLOTS] },
          skippedAt: { type: "string", format: "date-time" },
          messSavedInr: { type: "integer", const: MESS_SKIP_RULES.messSavedInr },
          contractorGainInr: { type: "integer", const: MESS_SKIP_RULES.contractorGainInr },
          studentCreditInr: { type: "integer", const: MESS_SKIP_RULES.studentCreditInr },
          status: { type: "string", enum: [...MESS_SKIP_STATUSES] },
        },
      },
      JoinWaveRequest: {
        type: "object",
        required: ["siteId", "windowTime", "studentId", "restaurantId", "items"],
        properties: {
          siteId: { type: "string" },
          windowTime: { type: "string", example: "20:30" },
          studentId: { type: "string" },
          studentName: { type: "string" },
          roomNumber: { type: "string" },
          restaurantId: { type: "string" },
          items: { type: "array", items: { type: "object" } },
          instamartItems: { type: "array", items: { type: "object" } },
          applyMessCreditInr: { type: "number", default: 0 },
          joinedAt: { type: "string", format: "date-time" },
          windowDate: { type: "string", example: "2026-12-20" },
        },
      },
      EvaluateWaveRequest: {
        type: "object",
        properties: {
          minutesRemaining: { type: "number" },
          evaluatedAt: { type: "string", format: "date-time" },
          autoAssignCubbies: { type: "boolean", default: true },
        },
      },
      RackAssignRequest: {
        type: "object",
        properties: {
          waveId: { type: "string" },
          orderId: { type: "string" },
          orderIds: { type: "array", items: { type: "string" } },
          studentId: { type: "string" },
          riderId: { type: "string" },
          dropPhotoUrl: { type: "string", format: "uri" },
          droppedAt: { type: "string", format: "date-time" },
          tamperSealVerified: { type: "boolean", default: true },
        },
      },
      RackUnlockRequest: {
        type: "object",
        required: ["cubbyId"],
        properties: {
          cubbyId: { type: "string", example: "4B" },
          orderId: { type: "string" },
          studentId: { type: "string" },
          otp: { type: "string", pattern: "^\\d{6}$" },
          qrSealToken: { type: "string" },
          unlockedAt: { type: "string", format: "date-time" },
        },
      },
      MessSkipRequest: {
        type: "object",
        required: ["studentId", "hostelId", "mealSlot"],
        properties: {
          studentId: { type: "string" },
          hostelId: { type: "string" },
          mealSlot: { type: "string", enum: [...MEAL_SLOTS] },
          mealDate: { type: "string", example: "2026-12-21" },
          mealStartsAt: { type: "string", format: "date-time" },
          skippedAt: { type: "string", format: "date-time" },
        },
      },
      HealthResponse: {
        type: "object",
        required: ["status", "service", "version", "mode", "store", "uptimeSeconds", "timestamp"],
        properties: {
          status: { type: "string", const: "ok" },
          service: { type: "string" },
          version: { type: "string" },
          mode: { type: "string", enum: ["mock", "live"] },
          store: { type: "string", enum: ["sqlite", "memory"] },
          uptimeSeconds: { type: "number" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
    },
  },
} as const;
