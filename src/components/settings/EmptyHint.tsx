import { ReactNode } from "react";

export default function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <p className="font-body-sm text-on-surface-variant/70 italic bg-surface-container-lowest p-md rounded-xl border border-dashed border-outline-variant text-center">
      {children}
    </p>
  );
}