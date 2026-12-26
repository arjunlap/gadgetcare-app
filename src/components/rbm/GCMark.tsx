/* Logo GadgetCare — versi shell offline (setara GCMark di web asli) */
export function GCMark({ size = 32 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-md font-extrabold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "linear-gradient(135deg,#206bc4,#4d9eff)",
      }}
    >
      GC
    </span>
  );
}
