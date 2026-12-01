import type { CSSProperties } from "react";

export type ImageDevice = "desktop" | "tablet" | "mobile";
export type ImagePosition = { x: number; y: number; zoom: number };
export type ImageFraming = Record<ImageDevice, ImagePosition> & {
  mode: "cover" | "contain";
};
export type ImageSection = "cover" | "portrait" | "hero" | "divider" | "gallery" | "story" | "venue" | "dress" | "closing";
export const imageDevices = ["desktop", "tablet", "mobile"] as const;
export const centerPosition: ImagePosition = { x: 50, y: 50, zoom: 1 };
export const defaultFraming: ImageFraming = {
  mode: "cover", desktop: centerPosition, tablet: centerPosition, mobile: centerPosition,
};

export function imageFramingKey(placement: string, url: string) {
  return placement + ":" + url;
}

export function imageFramingStyle(framing: ImageFraming): CSSProperties {
  return {
    "--image-fit": framing.mode,
    "--image-desktop-position": framing.desktop.x + "% " + framing.desktop.y + "%",
    "--image-desktop-zoom": framing.desktop.zoom,
    "--image-tablet-position": framing.tablet.x + "% " + framing.tablet.y + "%",
    "--image-tablet-zoom": framing.tablet.zoom,
    "--image-mobile-position": framing.mobile.x + "% " + framing.mobile.y + "%",
    "--image-mobile-zoom": framing.mobile.zoom,
  } as CSSProperties;
}
