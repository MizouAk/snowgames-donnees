import React, { useMemo } from "react";
import Box from "@mui/material/Box";
import { resolveProductImage } from "../config/api";
import { PLACEHOLDER_IMG } from "../utils/placeholder";

function collectBuildItems(build) {
  if (!build || typeof build !== "object") return [];
  return [
    build.case,
    build.gpu,
    build.motherboard,
    build.cpu,
    build.ram,
    build.psu,
    build.storage?.ssd,
    build.storage?.hdd,
    ...(Array.isArray(build.cooling) ? build.cooling : []),
  ].filter(Boolean);
}

export default function PcReview3DPreview({ title, hint, build }) {
  const gallery = useMemo(() => {
    const selectedItems = collectBuildItems(build);
    const mapped = selectedItems
      .map((item) => ({
        src: resolveProductImage(item) || PLACEHOLDER_IMG,
        key: String(item?.id ?? item?.name ?? "item"),
      }))
      .filter((entry) => !!entry.src);

    if (mapped.length > 0) return mapped;
    return [{ src: PLACEHOLDER_IMG, key: "placeholder" }];
  }, [build]);

  return (
    <div className="pc-review-3d-panel">
      {(title || hint) && (
        <div className="pc-review-3d-head">
          {title ? <h3 className="pc-review-3d-title">{title}</h3> : null}
          {hint ? <p className="pc-review-3d-hint">{hint}</p> : null}
        </div>
      )}
      <div className="pc-review-3d-canvas-wrap">
        <div className="pc-review-build-gallery" aria-hidden="true">
          {gallery.map(({ src, key }, idx) => (
            <Box
              key={`${key}-${idx}`}
              component="img"
              src={src}
              alt="Build preview"
              sx={{ "--i": idx }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
