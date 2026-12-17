"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function BotonRevisar() {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pendiente}
      onClick={() => startTransition(() => router.refresh())}
      className="flex-none rounded-full border border-linea bg-white px-4 py-2 text-[0.8rem] font-semibold text-navy transition hover:border-tinta2 disabled:opacity-60"
    >
      {pendiente ? "Revisando…" : "Volver a revisar"}
    </button>
  );
}
