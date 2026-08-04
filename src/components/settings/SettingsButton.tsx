import { ReactNode } from "react";

type Tone = "primary" | "surface";

interface SettingsButtonProps {
  tone?: Tone;
  icon?: string;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}

export default function SettingsButton({
  tone = "surface",
  icon,
  onClick,
  className = "",
  children,
}: SettingsButtonProps) {
  const styles: Record<Tone, string> = {
    primary: "bg-primary text-on-primary hover:brightness-110 active:scale-[0.98]",
    surface: "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
  };
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-xs px-lg py-2 rounded-xl text-label-md font-medium transition-all whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {icon && <span className="material-symbols-outlined text-[18px]">{icon}</span>}
      {children}
    </button>
  );
}