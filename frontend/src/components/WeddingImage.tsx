import { useState, type ComponentProps } from "react";
import { imageFramingStyle, type ImageFraming } from "../lib/imageFraming";
import weddingImages from "../lib/weddingImages.json";

const assets: Record<string, { webp?: string; width: number; height: number }> = weddingImages;
type ImageProps = ComponentProps<"img"> & { fallback?: string; framing?: ImageFraming };

export function weddingImageSource(source: string) {
  return assets[source]?.webp ?? source;
}

export function WeddingImage(props: ImageProps) {
  return props.src ? <ImageWithFallback key={props.src} {...props} /> : null;
}

function ImageWithFallback({
  src = "", fallback, alt = "", loading = "lazy", width, height, framing, className, style, ...props
}: ImageProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const candidates = [weddingImageSource(src), src, fallback && weddingImageSource(fallback), fallback];
  const source = candidates.find((candidate) => candidate && !failed.includes(candidate));
  const dimensions = assets[src];

  if (!source) {
    return alt ? <span className="wedding-image-unavailable" role="img" aria-label={alt}>Photo unavailable</span> : null;
  }

  return (
    <img {...props}
      className={framing ? [className, "wedding-framed-image"].filter(Boolean).join(" ") : className}
      data-image-fit={framing?.mode}
      style={framing ? { ...style, ...imageFramingStyle(framing) } : style}
      src={source} alt={alt} loading={loading} decoding="async"
      width={width ?? dimensions?.width} height={height ?? dimensions?.height}
      onError={() => setFailed((previous) => [...previous, source])} />
  );
}
