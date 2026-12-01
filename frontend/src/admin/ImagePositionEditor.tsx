import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { WeddingImage } from "../components/WeddingImage";
import { apiAssetUrl, apiDownload } from "../lib/api";
import {
  centerPosition, defaultFraming, imageDevices, type ImageDevice,
  type ImageFraming, type ImagePosition, type ImageSection,
} from "../lib/imageFraming";
import "./imagePositionEditor.css";

type Props = {
  url: string;
  accessToken: string;
  galleryIndex?: number;
  galleryCount?: number;
  label: string;
  section: ImageSection;
  value?: ImageFraming;
  onSave: (value: ImageFraming | undefined) => void;
  onClose: () => void;
};

const frames: Record<ImageSection, Record<ImageDevice, number>> = {
  cover: { desktop: 1440 / 900, tablet: 820 / 1180, mobile: 390 / 844 },
  hero: { desktop: 1440 / 900, tablet: 820 / 1180, mobile: 390 / 844 },
  divider: { desktop: 1440 / 738, tablet: 820 / 900, mobile: 390 / 574 },
  portrait: { desktop: 1, tablet: 1, mobile: 1 },
  gallery: { desktop: 325 / 174, tablet: 376 / 154, mobile: 348 / 260 },
  story: { desktop: 463 / 520, tablet: 784 / 560, mobile: 354 / 460 },
  venue: { desktop: 476 / 428, tablet: 782 / 428, mobile: 352 / 368 },
  dress: { desktop: 2 / 3, tablet: 2 / 3, mobile: 2 / 3 },
};

type FaceDetectorConstructor = new (options: { fastMode: boolean }) => {
  detect(image: HTMLImageElement): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
};

function clampPosition(value: number) {
  return Math.round(Math.max(0, Math.min(100, value)));
}

export default function ImagePositionEditor({ url, accessToken, galleryIndex, galleryCount, label, section, value, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(value ?? defaultFraming);
  const [device, setDevice] = useState<ImageDevice>("desktop");
  const [sync, setSync] = useState(false);
  const [notice, setNotice] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [reset, setReset] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const revision = useRef(0);
  const drag = useRef<{ x: number; y: number; position: ImagePosition } | null>(null);
  const position = draft[device];
  const source = apiAssetUrl(url);
  const uploadId = /^\/api\/wedding-content\/media\/(\d+)$/.exec(url)?.[1];
  const [original, setOriginal] = useState(uploadId ? "" : source);
  const [originalError, setOriginalError] = useState(false);
  const [naturalRatio, setNaturalRatio] = useState(0);

  useEffect(() => {
    if (!uploadId) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void apiDownload("/admin/content/media/" + uploadId + "/original", {
      headers: { Authorization: "Bearer " + accessToken },
      signal: controller.signal,
    }).then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setOriginal(objectUrl);
    }).catch(() => {
      if (!controller.signal.aborted) setOriginalError(true);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [uploadId, accessToken]);

  function frameRatio() {
    if (section === "dress") return naturalRatio || frames.dress[device];
    if (section === "gallery") {
      if (galleryIndex === 0) {
        return { desktop: 583 / 368, tablet: 770 / 326, mobile: 348 / 437 }[device];
      }
      if (device === "desktop" && (galleryIndex === 1 || galleryIndex === 2)) return 411 / 174;
      if (device === "tablet" && galleryCount && galleryCount % 2 === 0 && galleryIndex === galleryCount - 1) {
        return 770 / 154;
      }
    }
    return frames[section][device];
  }

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function applyPosition(next: ImagePosition, mode = draft.mode) {
    revision.current++;
    setReset(false);
    setDraft((current) => sync
      ? { ...current, mode, desktop: next, tablet: next, mobile: next }
      : { ...current, mode, [device]: next });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    applyPosition({
      ...start.position,
      x: clampPosition(start.position.x - (event.clientX - start.x) / bounds.width * 100),
      y: clampPosition(start.position.y - (event.clientY - start.y) / bounds.height * 100),
    });
  }

  function sourcePoint(clientX: number, clientY: number, frame: HTMLDivElement) {
    const bounds = frame.getBoundingClientRect();
    const image = frame.querySelector("img");
    if (!image?.naturalWidth) return position;
    const fit = draft.mode === "cover" ? Math.max : Math.min;
    const scale = fit(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
    const sourceX = (clientX - bounds.left - bounds.width * position.x / 100)
      / (image.naturalWidth * scale * position.zoom) * 100 + position.x;
    const sourceY = (clientY - bounds.top - bounds.height * position.y / 100)
      / (image.naturalHeight * scale * position.zoom) * 100 + position.y;
    return { ...position, x: clampPosition(sourceX), y: clampPosition(sourceY) };
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    drag.current = null;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 4) return;
    applyPosition(sourcePoint(event.clientX, event.clientY, event.currentTarget));
  }

  async function centerSubjects() {
    const image = preview.current?.querySelector("img");
    const Detector = (window as Window & { FaceDetector?: FaceDetectorConstructor }).FaceDetector;
    const currentRevision = ++revision.current;
    setDetecting(true);
    let next = centerPosition;
    let mode = draft.mode;
    let message = "Automatic detection is unavailable. The image has been centered.";
    try {
      if (Detector && image?.naturalWidth) {
        const faces = await new Detector({ fastMode: true }).detect(image);
        if (faces.length) {
          const boxes = faces.map((face) => face.boundingBox);
          const left = Math.min(...boxes.map((box) => box.left));
          const right = Math.max(...boxes.map((box) => box.right));
          const top = Math.min(...boxes.map((box) => box.top));
          const bottom = Math.max(...boxes.map((box) => box.bottom));
          next = {
            x: clampPosition((left + right) / 2 / image.naturalWidth * 100),
            y: clampPosition((top + bottom) / 2 / image.naturalHeight * 100),
            zoom: 1,
          };
          const bounds = preview.current?.getBoundingClientRect();
          if (bounds) {
            const scale = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
            if ((right - left) * scale > bounds.width * 0.9 || (bottom - top) * scale > bounds.height * 0.9) {
              mode = "contain";
            }
          }
          message = "Centered on the detected faces. You can adjust the framing manually.";
        } else {
          message = "No faces detected. The image has been centered.";
        }
      }
    } catch {
      // Manual positioning is available on every browser.
    }
    if (currentRevision === revision.current) {
      applyPosition(next, mode);
      setNotice(message);
    }
    setDetecting(false);
  }

  return (
    <dialog className="image-position-editor" ref={dialog} aria-labelledby="image-position-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <h3 id="image-position-title">Position {label}</h3>
      <div className="image-position-devices" aria-label="Preview device">
        {imageDevices.map((choice) => (
          <button key={choice} type="button" aria-pressed={choice === device}
            onClick={() => { revision.current++; setDevice(choice); }}>
            {choice[0].toUpperCase() + choice.slice(1)}
          </button>
        ))}
      </div>
      <div className="image-position-comparison">
        <figure>
          {original ? <img src={original} alt="Original image" /> :
            <p role="status">{originalError ? "Original preview is unavailable." : "Loading original image..."}</p>}
          <figcaption>Original</figcaption>
        </figure>
        <figure>
          <div className="image-position-frame" ref={preview} data-device={device}
            style={{ "--frame-ratio": frameRatio() } as CSSProperties}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, position };
            }}
            onPointerMove={move} onPointerUp={finishDrag} onPointerCancel={() => { drag.current = null; }}>
            <WeddingImage src={source} framing={draft} alt="Website framing preview"
              onLoad={(event) => setNaturalRatio(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)} />
            <span className="image-position-marker" aria-hidden="true"
              style={{ left: position.x + "%", top: position.y + "%" }} />
          </div>
          <figcaption>Website preview using the optimized image when available</figcaption>
        </figure>
      </div>
      <p>Click to set a focal point or drag to reposition. You can also use the sliders.</p>
      <label>
        <input type="checkbox" checked={sync} onChange={(event) => {
          setSync(event.target.checked);
          if (event.target.checked) {
            revision.current++;
            setDraft({ ...draft, desktop: position, tablet: position, mobile: position });
          }
        }} />
        Synchronize all devices
      </label>
      <label>Display mode
        <select value={draft.mode} onChange={(event) => {
          revision.current++;
          setReset(false);
          setDraft({ ...draft, mode: event.target.value as ImageFraming["mode"] });
        }}>
          <option value="cover">Fill container</option>
          <option value="contain">Fit entire image</option>
        </select>
      </label>
      {([["x", "Horizontal position"], ["y", "Vertical position"], ["zoom", "Zoom"]] as const).map(([key, name]) => (
        <label key={key}>{name} <span aria-hidden="true">{position[key]}{key === "zoom" ? "×" : "%"}</span>
          <input type="range" min={key === "zoom" ? 1 : 0} max={key === "zoom" ? 3 : 100}
            step={key === "zoom" ? 0.05 : 1} value={position[key]}
            onChange={(event) => applyPosition({ ...position, [key]: Number(event.target.value) })} />
        </label>
      ))}
      <div className="image-position-devices">
        <button type="button" onClick={() => applyPosition({ ...position, x: 50, y: 50 })}>Center image</button>
        <button type="button" disabled={detecting} onClick={() => void centerSubjects()}>Auto-center subjects</button>
        <button type="button" onClick={() => { revision.current++; setDraft(defaultFraming); setReset(true); setNotice(""); }}>Reset to default</button>
      </div>
      {notice && <p role="status">{notice}</p>}
      <div className="image-position-devices">
        <button type="button" onClick={() => onSave(reset ? undefined : draft)}>Save positioning</button>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </dialog>
  );
}
