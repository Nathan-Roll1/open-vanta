"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label = "Print / PDF" }: { label?: string }) {
  return (
    <button onClick={() => window.print()} className="btn-outline no-print" title="Print or save as PDF">
      <Printer className="h-4 w-4" />
      {label}
    </button>
  );
}
