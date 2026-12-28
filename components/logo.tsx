import { IconBulbFilled } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

/** The same mark as the app icon (app/icon.svg). */
export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center bg-linear-160 from-[#3f86f2] to-[#164fae] text-white", className)}>
      <IconBulbFilled className="size-[70%]" />
    </span>
  );
}
