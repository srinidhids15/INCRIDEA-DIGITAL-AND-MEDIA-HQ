import Image from "next/image";
import { cn } from "@/lib/utils";
import logo from "../../public/brand/incridea-logo.png";

/**
 * The official Incridea logo, unmodified. Sized by height only so it is never stretched or cropped.
 * The artwork is black, so in dark mode it sits on a white chip instead of being recoloured.
 */
export function Logo({ height = 40, className, priority }: { height?: number; className?: string; priority?: boolean }) {
  return (
    <span className={cn("inline-flex shrink-0 dark:rounded-md dark:bg-white dark:p-1.5", className)}>
      <Image
        src={logo}
        alt="Incridea"
        priority={priority}
        style={{ height, width: "auto" }}
        sizes={`${Math.ceil((height * logo.width) / logo.height)}px`}
      />
    </span>
  );
}
