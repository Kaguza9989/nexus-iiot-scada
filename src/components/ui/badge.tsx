import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-primary/25 bg-primary/15 text-primary shadow-xs shadow-cyan-500/10",
        secondary: "border-border/60 bg-secondary/80 text-secondary-foreground",
        success:
          "border-emerald-500/35 bg-emerald-500/15 text-emerald-400 shadow-xs shadow-emerald-500/10",
        warning:
          "border-amber-500/35 bg-amber-500/15 text-amber-400 shadow-xs shadow-amber-500/10",
        destructive:
          "border-rose-500/45 bg-rose-500/15 text-rose-400 shadow-xs shadow-rose-500/15",
        outline: "border-border/80 text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
