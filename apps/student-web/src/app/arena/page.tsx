import React from "react";
import { StreakCard } from "@/components/arena/StreakCard";
import { LeaderboardPanel } from "@/components/arena/LeaderboardPanel";
import { DineCashMarketplace } from "@/components/arena/DineCashMarketplace";

export default function ArenaPage() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
      <div className="space-y-5">
        <StreakCard />
        <LeaderboardPanel />
      </div>
      <DineCashMarketplace />
    </div>
  );
}
