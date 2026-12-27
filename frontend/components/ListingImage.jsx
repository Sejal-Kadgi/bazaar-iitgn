"use client";

import { useState } from "react";
import { PLACEHOLDER_IMAGE } from "@/lib/constants";
import { resizedUrl } from "@/lib/images";

// Shows a photo at a sensible size. If that copy fails it tries the original,
// and then the placeholder.
export default function ListingImage({ src, width, alt, ...props }) {
  const [failed, setFailed] = useState({ src, count: 0 });
  const failures = failed.src === src ? failed.count : 0;
  const choices = src ? [resizedUrl(src, width), src, PLACEHOLDER_IMAGE] : [PLACEHOLDER_IMAGE];

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={choices[Math.min(failures, choices.length - 1)]}
      alt={alt}
      onError={() => failures < choices.length - 1 && setFailed({ src, count: failures + 1 })}
      {...props}
    />
  );
}
