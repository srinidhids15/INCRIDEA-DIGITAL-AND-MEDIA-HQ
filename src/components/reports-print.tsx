"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (print or "Save as PDF"); the app chrome is hidden by print CSS. */
export function PrintButton() {
  return (
    <Button size="sm" variant="outline" onClick={() => window.print()}>
      <PrinterIcon /> Print / PDF
    </Button>
  );
}
