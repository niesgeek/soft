import { useEffect, useState } from "react";

export function Icon({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const letter = name.trim().charAt(0).toUpperCase() || "软";
  if (failed || !src) {
    return (
      <span className="icon-fallback" aria-hidden="true">
        {letter}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={32}
      height={32}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
