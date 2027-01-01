import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know the design-system tokens declared in src/app/globals.css (@theme).
 * Without this, a custom size such as `text-body` is mistaken for a colour and silently removes
 * a real colour class such as `text-white` (seen as a contrast failure on the sign-in button).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["display", "title", "heading", "body", "body-sm", "small", "caption", "label"],
      tracking: ["heading", "chip", "label"],
      radius: ["control", "card", "panel", "inner", "check"],
      shadow: ["card", "overlay", "nav-active"],
    },
  },
});

/** shadcn/ui class helper: merge conditional classes without Tailwind conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
