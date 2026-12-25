export function BrandLogo({ className = "brand-logo-svg" }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      width={36}
      height={36}
      aria-hidden="true"
      className={className}
    />
  );
}
