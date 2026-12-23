import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** shadcn's class joiner: conditional classes, and a later utility wins over an earlier one. Chat screen only. */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
