import { AppLogo } from "../../icons/AppLogo";

export default function SplashScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-background">
      {/* Faint grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(var(--outline) 1px, transparent 1px), linear-gradient(90deg, var(--outline) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Logo */}
      <div className="relative">
        <div className="absolute inset-0 rounded-3xl bg-primary/20 blur-3xl" />
        <AppLogo className="relative h-24 w-24 drop-shadow-[0_0_24px_rgba(6,182,212,0.35)]" />
      </div>

      {/* Wordmark */}
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h1 className="font-headline text-3xl font-semibold tracking-tight text-on-surface">
          Dev<span className="text-primary">Dock</span>
        </h1>
        <p className="font-body-sm text-sm text-on-surface-variant">
          Local dev servers, docked.
        </p>
      </div>

      {/* Spinner */}
      <div className="mt-4 flex items-center gap-2.5">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-on-surface-variant/30 border-t-primary" />
        <span className="font-label-sm text-xs tracking-wide text-on-surface-variant">
          Initializing Core…
        </span>
      </div>
    </div>
  );
}