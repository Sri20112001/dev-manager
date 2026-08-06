import { ReactNode } from "react";
import type { LucideIcon } from "../ui/icons";

type Tone = "primary" | "surface";

interface SettingsButtonProps {
  tone?: Tone;
  icon?: LucideIcon;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
}

export default function SettingsButton({
  tone = "surface",
  icon: Icon,
  onClick,
  className = "",
  disabled = false,
  children,
}: SettingsButtonProps) {
  const styles: Record<Tone, string> = {
    primary: "bg-primary text-on-primary hover:brightness-110 active:scale-[0.98]",
    surface: "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-xs px-lg py-2 rounded-xl text-label-md font-medium transition-all whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none ${styles[tone]} ${className}`}
    >
      {Icon && <Icon className="w-[18px] h-[18px]" />}
      {children}
    </button>
  );
}