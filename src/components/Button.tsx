import { ReactNode } from "react";

type Variant = "primary" | "secondary" | "outline" | "danger" | "ghost";

interface ButtonProps {
  variant?: Variant;
  icon?: string;
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
}

export default function Button({
  variant = "primary",
  icon,
  children,
  onClick,
  disabled,
  className = "",
  title,
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 font-label-caps text-label-caps rounded-lg px-3 py-1.5 transition-all disabled:opacity-50 disabled:pointer-events-none select-none";
  const variants: Record<Variant, string> = {
    primary: "bg-primary text-on-primary hover:brightness-110",
    secondary: "bg-primary-container text-on-primary-container hover:brightness-110",
    outline: "bg-surface-variant text-on-surface hover:bg-outline-variant",
    danger: "bg-error/10 text-error hover:bg-error/20 border border-error/20",
    ghost: "text-on-surface-variant hover:bg-surface-variant",
  };
  return (
    <button className={`${base} ${variants[variant]} ${className}`} onClick={onClick} disabled={disabled} title={title}>
      {icon && <span className="material-symbols-outlined text-[16px]">{icon}</span>}
      {children}
    </button>
  );
}
