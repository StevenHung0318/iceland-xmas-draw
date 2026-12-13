import { Suspense } from "react";
import { connection } from "next/server";

import { EventApp } from "@/components/event-app";
import { isPreviewMode } from "@/lib/keys";

export default function HomePage() {
  return (
    <Suspense fallback={<p className="px-5 pt-16 text-center text-sm text-[#e7c87e]">Tripola</p>}>
      <PreviewApp />
    </Suspense>
  );
}

async function PreviewApp() {
  await connection();
  return <EventApp preview={isPreviewMode()} />;
}
