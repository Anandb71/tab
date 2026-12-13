import type { Metadata } from "next";
import { Approve } from "@/components/Approve";

export const metadata: Metadata = { title: "SOLISTAIR: approve another round" };

export default function Page() {
  return <Approve />;
}
