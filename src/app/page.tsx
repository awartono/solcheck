import { Suspense } from "react";
import { SolCheckApp } from "@/components/SolCheckApp";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
          Loading SolCheck…
        </div>
      }
    >
      <SolCheckApp />
    </Suspense>
  );
}
