import type { SwiggyMcpMode, WaveEvent } from "@campus-pulse/contracts";

/**
 * Adapter bridging Phase 1 wave events to Phase 2 (mcp-orch) when SWIGGY_MCP_MODE=live.
 * In `mock` mode (default), events are captured locally with zero network dependency.
 */
export class SwiggyMcpBridge {
  public readonly emittedLog: WaveEvent[] = [];

  constructor(
    public readonly mode: SwiggyMcpMode,
    private readonly baseUrl: string
  ) {}

  async publishWaveEvent(event: WaveEvent): Promise<void> {
    this.emittedLog.push(event);
    if (this.mode !== "live") {
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    try {
      await fetch(`${this.baseUrl}/hooks/wave-event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
        signal: controller.signal,
      });
    } catch (err) {
      // Non-fatal so Phase 1 never stalls if Phase 2 MCP orchestrator is offline.
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[wave-engine] live MCP hook failed (${msg})`);
    } finally {
      clearTimeout(timeout);
    }
  }
}
