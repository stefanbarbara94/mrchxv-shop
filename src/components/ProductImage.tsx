"use client";

import { useState } from "react";

/**
 * Renders a Makito product photo via the /api/image proxy. If the photo
 * 404s (happens occasionally — a supplier catalogue this size always has a
 * few gaps) or there's no image path at all, shows a plain "no image"
 * placeholder instead of the browser's broken-image icon.
 */
export function ProductImage({
  src,
  alt,
}: {
  src?: string | null;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "grid",
          placeItems: "center",
          background: "#e9eae8",
        }}
      >
        <span className="small muted">No image available</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/image/${src}`}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}
