"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Send,
  ShoppingCart,
  Ticket,
  UtensilsCrossed,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  SWIGGY_MCP_SERVER_LABELS,
  SWIGGY_MCP_UPSTREAM_TOOL_COUNTS,
  type McpServerName,
  type McpToolTrace,
} from "@/lib/contracts";
import { QUICK_COPILOT_PROMPTS } from "@/lib/fixtures";
import { usePulse } from "@/lib/pulse-store";

const SERVER_META: Record<
  McpServerName,
  { icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  food: { icon: UtensilsCrossed, badgeClass: "bg-brand-orange-soft text-brand-orange-ink border-brand-orange/30" },
  im: { icon: ShoppingCart, badgeClass: "bg-[#EAF3FF] text-[#144D9C] border-[#BBD7FA]" },
  dineout: { icon: Bot, badgeClass: "bg-status-green-soft text-status-green border-[#0F7B4F]/25" },
  scenes: { icon: Ticket, badgeClass: "bg-[#F4EEFF] text-[#5B21B6] border-[#D8C4FA]" },
};

function ToolTraceBadge({ trace }: { trace: McpToolTrace }) {
  const [open, setOpen] = useState(false);
  const meta = SERVER_META[trace.server];
  const Icon = meta.icon;

  return (
    <div className="rounded-xl border border-line bg-canvas text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[36px] w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
          >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {SWIGGY_MCP_SERVER_LABELS[trace.server]}
          </span>
          <code className="break-all font-mono text-[11px] font-bold text-brand-charcoal">
            {trace.toolName}
          </code>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-status-green">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            {trace.status}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold tabular-nums text-[#4A4A58]">
          {trace.latencyMs}ms
          {open ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
      </button>

      {open ? (
        <div className="grid grid-cols-1 gap-2 border-t border-line p-2.5 sm:grid-cols-2">
          <div>
            <span className="block text-[10px] font-bold text-[#4A4A58]">Args</span>
            <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-2 font-mono text-[10px] leading-relaxed text-brand-charcoal">
              {JSON.stringify(trace.args, null, 2)}
            </pre>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-[#4A4A58]">Result preview</span>
            <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-2 font-mono text-[10px] leading-relaxed text-brand-charcoal">
              {JSON.stringify(trace.resultPreview, null, 2)}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CopilotWorkspace() {
  const { copilotMessages, copilotSending, sendCopilotPrompt, mode } = usePulse();
  const { pushToast } = useToast();
  const [draft, setDraft] = useState("");

  const totalTools = Object.values(SWIGGY_MCP_UPSTREAM_TOOL_COUNTS).reduce((a, b) => a + b, 0);

  const submitPrompt = async (text: string) => {
    const clean = text.trim();
    if (!clean || copilotSending) return;
    setDraft("");
    const res = await sendCopilotPrompt(clean);
    if (!res.ok) {
      pushToast(res.message, "warning");
    }
  };

  return (
    <section
      aria-label="Campus Copilot MCP chat"
      className="flex flex-col rounded-3xl border border-line bg-surface shadow-card"
    >
      {/* Header + 4-Server MCP Coverage Strip */}
      <div className="border-b border-line p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-charcoal text-brand-orange">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold leading-tight text-brand-charcoal">
                Campus Squad Copilot
              </h1>
              <p className="text-xs text-[#4A4A58]">
                Orchestrating {totalTools} tools across 4 Swiggy MCP servers ({mode})
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.keys(SWIGGY_MCP_UPSTREAM_TOOL_COUNTS) as McpServerName[]).map((server) => {
            const meta = SERVER_META[server];
            const Icon = meta.icon;
            return (
              <span
                key={server}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums ${meta.badgeClass}`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                {SWIGGY_MCP_SERVER_LABELS[server]} · {SWIGGY_MCP_UPSTREAM_TOOL_COUNTS[server]} tools
              </span>
            );
          })}
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="flex-1 space-y-4 p-4 sm:p-5">
        {copilotMessages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <article
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[85%] ${
                  isUser
                    ? "bg-brand-charcoal text-white"
                    : "border border-line bg-surface text-brand-charcoal"
                }`}
              >
                <p>{msg.content}</p>
                <span
                  className={`mt-1.5 block text-[10px] font-medium tabular-nums ${
                    isUser ? "text-white/70" : "text-[#4A4A58]"
                  }`}
                >
                  {msg.timestampLabel}
                  {msg.mode ? ` · ${msg.mode} MCP` : ""}
                </span>
              </div>

              {msg.toolTraces && msg.toolTraces.length > 0 ? (
                <div className="mt-2 w-full max-w-[96%] space-y-1.5 sm:max-w-[90%]">
                  {msg.toolTraces.map((trace) => (
                    <ToolTraceBadge key={trace.traceId} trace={trace} />
                  ))}
                </div>
              ) : null}

              {msg.suggestedAction ? (
                <Link
                  href={msg.suggestedAction.href}
                  className="mt-2 inline-flex min-h-[36px] items-center rounded-xl border border-brand-orange-ink/40 bg-brand-orange-soft px-3 py-1.5 text-xs font-extrabold text-brand-orange-ink hover:bg-brand-orange hover:text-brand-charcoal"
                >
                  {msg.suggestedAction.label}
                </Link>
              ) : null}
            </article>
          );
        })}

        {copilotSending ? (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-line bg-canvas px-4 py-2.5 text-xs font-semibold text-[#4A4A58]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-orange" aria-hidden="true" />
            Calling Swiggy MCP tools…
          </div>
        ) : null}
      </div>

      {/* Quick Prompts & Composer */}
      <div className="border-t border-line bg-canvas/60 p-4 sm:p-5 rounded-b-3xl">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_COPILOT_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => void submitPrompt(chip)}
              disabled={copilotSending}
              className="min-h-[34px] rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-brand-charcoal hover:border-brand-orange-ink hover:text-brand-orange-ink disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPrompt(draft);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="copilot-input" className="sr-only">
            Message Campus Squad Copilot
          </label>
          <input
            id="copilot-input"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask Copilot to bundle bowls, split UPI, or find Dineout perks…"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#C6C6D4] bg-surface px-3.5 text-sm text-brand-charcoal placeholder:text-[#666678]"
          />
          <button
            type="submit"
            disabled={copilotSending || !draft.trim()}
            aria-label="Send message to Copilot"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-orange px-4 text-sm font-extrabold text-brand-charcoal disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </section>
  );
}
