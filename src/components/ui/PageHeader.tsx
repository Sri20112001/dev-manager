import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}

export default function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 min-h-[52px] pb-3 border-b border-outline-variant shrink-0">
      <div className="flex flex-wrap items-baseline gap-x-3 min-w-0">
        <h1 className="text-[19px] font-semibold tracking-tight text-on-surface truncate">{title}</h1>
        {subtitle && <p className="text-xs text-on-surface-variant truncate">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
