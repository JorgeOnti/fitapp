export function LaunchSplash({
  fullScreen = false,
  label = 'Cargando…',
}: {
  fullScreen?: boolean;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`flex flex-col items-center justify-center gap-5 px-6 text-center bg-[var(--bg)] text-[var(--text)] ${
        fullScreen ? 'h-full w-full' : 'min-h-[60dvh] w-full'
      }`}
      style={
        fullScreen
          ? {
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }
          : undefined
      }
    >
      <div
        className="p-[3px] rounded-[26px] shadow-2xl animate-heart-pop"
        style={{
          background: 'linear-gradient(135deg, #ff6b6b, #2ed3a0)',
        }}
      >
        <div className="rounded-[23px] bg-[var(--bg)] p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="FitApp Dúo"
            width={80}
            height={80}
            className="w-20 h-20 rounded-[20px] block"
          />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xl font-extrabold font-heading tracking-tight">FitApp Dúo</p>
        <p className="text-xs text-[var(--text-muted)]">{label}</p>
      </div>

      <div className="w-36 h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
        <div
          className="h-full w-2/5 rounded-full animate-splash-bar"
          style={{
            background: 'linear-gradient(90deg, #ff6b6b, #2ed3a0)',
          }}
        />
      </div>
    </div>
  );
}
