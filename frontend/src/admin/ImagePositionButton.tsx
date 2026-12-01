import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import type { ImageFraming, ImageSection } from "../lib/imageFraming";

const Editor = lazy(() => import("./ImagePositionEditor"));

type Props = {
  url: string;
  accessToken: string;
  galleryIndex?: number;
  galleryCount?: number;
  label: string;
  section: ImageSection;
  value?: ImageFraming;
  onSave: (value: ImageFraming | undefined) => void;
};

export function ImagePositionButton({ onSave, ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Position image</button>
      {open && createPortal(
        <Suspense fallback={<p role="status">Loading image editor...</p>}>
          <Editor {...props} onClose={() => setOpen(false)} onSave={(value) => {
            onSave(value);
            setOpen(false);
          }} />
        </Suspense>,
        document.body,
      )}
    </>
  );
}
