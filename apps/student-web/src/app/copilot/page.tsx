import React from "react";
import { CopilotWorkspace } from "@/components/copilot/CopilotWorkspace";
import { CheckoutComparisonCard } from "@/components/copilot/CheckoutComparisonCard";
import { SquadSplitLedger } from "@/components/copilot/SquadSplitLedger";

export default function CopilotPage() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:items-start">
      <CopilotWorkspace />
      <div className="space-y-5 lg:sticky lg:top-20">
        <CheckoutComparisonCard />
        <SquadSplitLedger />
      </div>
    </div>
  );
}
