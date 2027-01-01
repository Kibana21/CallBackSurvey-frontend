import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] border text-[13.5px] font-semibold no-underline transition-colors disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-brand text-white hover:bg-brand-strong hover:text-white",
        secondary: "border-line-strong bg-surface text-ink hover:bg-surface-muted hover:text-ink",
        danger: "border-danger-line bg-surface text-danger hover:bg-danger-soft hover:text-danger",
        "danger-solid":
          "border-transparent bg-danger-deep text-white hover:bg-danger hover:text-white",
        ghost: "border-transparent bg-transparent text-ink-2 hover:bg-neutral-soft hover:text-ink",
      },
      size: {
        md: "h-9 px-3.5",
        sm: "h-8 px-2.5 text-[13px]",
        lg: "h-11 px-5 text-[14px]",
        icon: "size-9 px-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
