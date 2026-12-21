import type { Metadata } from "next";
import { AdminPortalView } from "@/components/admin/AdminPortalView";

export const metadata: Metadata = {
  title: "Admin, Mess & 3P Sponsor Portal | Swiggy Campus Pulse Ops",
  description:
    "Hostel gate bike-trip reduction tracker, EatRight wellness metrics, Rs 35/skip mess contractor profit ledger, and Rs 50k 3P rack wrap sponsorship slots.",
};

export default function AdminPage() {
  return <AdminPortalView />;
}
