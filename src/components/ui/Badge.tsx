import { ReactNode } from "react";

type Tone = "primary" | "success" | "error" | "warn" | "neutral";

interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
}

export default function Badge({ tone = "neutral", dot = false, children }: BadgeProps) {
  const tones: Record<Tone, string> = {
    primary: "bg-primary-container/20 text-primary border-primary/30",
    success: "bg-tertiary-container/20 text-tertiary border-tertiary/30",
    error: "bg-error/10 text-error border-error/30",
    warn: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    neutral: "bg-surface-variant text-on-surface-variant border-outline-variant",
  };
  const dotColor: Record<Tone, string> = {
    primary: "bg-primary",
    success: "bg-tertiary",
    error: "bg-error",
    warn: "bg-amber-400",
    neutral: "bg-on-surface-variant",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-label-caps text-[10px] uppercase font-bold ${tones[tone]}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor[tone]}`} />}
      {children}
    </span>
  );
}
