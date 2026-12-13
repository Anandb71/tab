import type { Metadata } from "next";
import { Approve } from "@/components/Approve";

export const metadata: Metadata = { title: "Approve another round — SOLISTAIR" };

export default function Page() {
  return <Approve />;
}
