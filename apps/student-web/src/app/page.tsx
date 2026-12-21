import React from "react";
import { WaveCountdownBanner } from "@/components/home/WaveCountdownBanner";
import { MessSkipCard } from "@/components/home/MessSkipCard";
import { PartnerFeed } from "@/components/home/PartnerFeed";

export default function StudentHubHomePage() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)]">
        <WaveCountdownBanner />
        <MessSkipCard />
      </div>
      <PartnerFeed />
    </div>
  );
}
