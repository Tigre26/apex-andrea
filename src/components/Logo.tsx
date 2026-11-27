export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#ff6a2b" />
      <path d="M12 48 L28 18 L36 32 L42 24 L54 48 Z" fill="#fff" />
      <path d="M28 18 L33 27.5 L30 31 L26 26 Z" fill="#ffd9c7" />
    </svg>
  );
}
