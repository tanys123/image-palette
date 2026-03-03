import { useEffect, useRef, useState } from "react";

const formatNumber = new Intl.NumberFormat().format;

function channelToHex(value) {
  return value.toString(16).padStart(2, "0").toUpperCase();
}

function rgbaToHex(r, g, b, a) {
  const rgb = `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`;
  return a === 255 ? rgb : `${rgb}${channelToHex(a)}`;
}

function toCssRgba(r, g, b, a) {
  return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}

function ColorCard({ title, color, onCopy, hintText }) {
  return (
    <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/70 p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-400">{title}</div>
      {color ? (
        <div className="mt-3 space-y-3">
          <div className="h-16 w-full rounded-lg border border-zinc-700" style={{ backgroundColor: color.css }} />
          <div className="text-sm font-semibold text-zinc-100">{color.hex}</div>
          <div className="text-xs text-zinc-400">
            rgba({color.r}, {color.g}, {color.b}, {color.a})
          </div>
          <div className="text-xs text-zinc-500">
            x: {formatNumber(color.x)} y: {formatNumber(color.y)}
          </div>
          <button
            type="button"
            onClick={() => onCopy(color.hex, color.hex)}
            className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
          >
            Copy Hex
          </button>
        </div>
      ) : (
        <div className="mt-3 text-sm text-zinc-500">{hintText || "Move pointer over the image."}</div>
      )}
    </div>
  );
}

export default function App() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const contextRef = useRef(null);
  const imageRef = useRef(null);
  const objectUrlRef = useRef("");
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [imageInfo, setImageInfo] = useState(null);
  const [hoverColor, setHoverColor] = useState(null);
  const [isHoveringImage, setIsHoveringImage] = useState(false);
  const [pickedColor, setPickedColor] = useState(null);
  const [recentColors, setRecentColors] = useState([]);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  function drawImageToCanvas(image) {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const maxWidth = Math.max(320, container.clientWidth);
    const maxHeight = 560;
    const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight, 1);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Could not initialize canvas.");

    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    contextRef.current = context;

    setImageInfo({
      name: image.dataset.fileName || "Uploaded image",
      originalWidth: image.naturalWidth,
      originalHeight: image.naturalHeight,
      displayWidth: width,
      displayHeight: height
    });
  }

  async function handleImageUpload(file) {
    setLoading(true);
    setError("");
    setHoverColor(null);
    setIsHoveringImage(false);
    setPickedColor(null);
    setRecentColors([]);

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;

    try {
      const image = await new Promise((resolve, reject) => {
        const nextImage = new Image();
        nextImage.onload = () => resolve(nextImage);
        nextImage.onerror = () => reject(new Error("Could not load the selected image."));
        nextImage.src = objectUrl;
        nextImage.dataset.fileName = file.name;
      });

      imageRef.current = image;
      drawImageToCanvas(image);
    } catch (uploadError) {
      setError(uploadError.message || "Failed to process image.");
    } finally {
      setLoading(false);
    }
  }

  function onFileChange(event) {
    const [file] = event.target.files || [];
    if (!file) return;
    handleImageUpload(file);
    event.target.value = "";
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function readColorFromPointer(event) {
    if (!imageInfo) return null;

    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return null;

    const rect = canvas.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const relativeX = pointerX / rect.width;
    const relativeY = pointerY / rect.height;
    const x = Math.floor(relativeX * canvas.width);
    const y = Math.floor(relativeY * canvas.height);

    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;

    const [r, g, b, a] = context.getImageData(x, y, 1, 1).data;
    return {
      key: `${r},${g},${b},${a}`,
      x,
      y,
      r,
      g,
      b,
      a,
      hex: rgbaToHex(r, g, b, a),
      css: toCssRgba(r, g, b, a),
      screenX: pointerX,
      screenY: pointerY
    };
  }

  function handlePointerMove(event) {
    const color = readColorFromPointer(event);
    if (!color) return;
    setIsHoveringImage(true);
    setHoverColor(color);
  }

  function handlePointerLeave() {
    setIsHoveringImage(false);
  }

  function handlePointerPick(event) {
    const color = readColorFromPointer(event);
    if (!color) return;

    setPickedColor(color);
    setRecentColors((previous) => {
      const deduped = previous.filter((item) => item.key !== color.key);
      return [color, ...deduped].slice(0, 16);
    });
  }

  async function copyText(value, label = value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(""), 1200);
    } catch {
      setCopied("");
    }
  }

  function redrawCurrentImage() {
    if (!imageRef.current) return;
    drawImageToCanvas(imageRef.current);
  }

  useEffect(() => {
    const onResize = () => redrawCurrentImage();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-7xl p-4 sm:p-8">
      <section className="rounded-2xl border border-zinc-700/60 bg-zinc-900/70 p-6 shadow-2xl shadow-black/30 backdrop-blur">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">Image Color Picker</h1>
        <p className="mt-2 text-sm text-zinc-300 sm:text-base">
          Upload an image, hover to inspect colors, and click to lock a color.
        </p>

        <div className="mt-6 text-xs text-zinc-400">Large images stay responsive because colors are sampled on-demand.</div>

        {error && <div className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        {loading && <div className="mt-4 text-sm text-zinc-300">Loading image...</div>}

        {imageInfo && (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="File" value={imageInfo.name} />
            <StatCard label="Original" value={`${formatNumber(imageInfo.originalWidth)} × ${formatNumber(imageInfo.originalHeight)}`} />
            <StatCard label="Canvas" value={`${formatNumber(imageInfo.displayWidth)} × ${formatNumber(imageInfo.displayHeight)}`} />
            <StatCard label="Recent Picks" value={formatNumber(recentColors.length)} />
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <section ref={containerRef} className="rounded-2xl border border-zinc-700/60 bg-zinc-900/70 p-6 shadow-2xl shadow-black/30 backdrop-blur">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-xs uppercase tracking-wide text-zinc-400">Click on image to pick color</div>
            {imageInfo && (
              <button
                type="button"
                onClick={openFilePicker}
                className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
              >
                Replace Image
              </button>
            )}
          </div>

          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />

          <div className="relative">
            <canvas
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerDown={handlePointerPick}
              onPointerLeave={handlePointerLeave}
              className={`w-full rounded-xl border bg-black/20 ${imageInfo ? "border-zinc-700/70" : "min-h-64 border-dashed border-zinc-700/70"}`}
            />

            {!imageInfo && (
              <div className="pointer-events-none absolute inset-0 flex min-h-64 items-center justify-center p-6">
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="pointer-events-auto rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-sm font-medium text-cyan-100 hover:bg-cyan-500/25"
                >
                  Upload image to start picking colors
                </button>
              </div>
            )}

            {imageInfo && hoverColor && isHoveringImage && (
              <div
                className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-cyan-200/90 bg-cyan-200/20 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                style={{ left: `${hoverColor.screenX}px`, top: `${hoverColor.screenY}px` }}
              />
            )}
          </div>
        </section>

        <section className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          <ColorCard
            title="Hovered Color"
            color={hoverColor}
            onCopy={copyText}
            hintText="Move pointer over the image. Last hovered color stays visible."
          />
          <ColorCard title="Picked Color" color={pickedColor} onCopy={copyText} />

          <div className="rounded-2xl border border-zinc-700/60 bg-zinc-900/70 p-4 shadow-2xl shadow-black/30 backdrop-blur">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-100">Recent Colors</h2>
              <button
                type="button"
                onClick={() => copyText(recentColors.map((color) => color.hex).join("\n"), "recent hex list")}
                className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!recentColors.length}
              >
                Copy List
              </button>
            </div>

            {!!recentColors.length ? (
              <div className="grid grid-cols-2 gap-2">
                {recentColors.map((color) => (
                  <button
                    key={`${color.key}-${color.x}-${color.y}`}
                    type="button"
                    onClick={() => copyText(color.hex, color.hex)}
                    className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 text-left transition hover:-translate-y-0.5 hover:border-zinc-500"
                    title={`Copy ${color.hex}`}
                  >
                    <div className="h-10 w-full" style={{ backgroundColor: color.css }} />
                    <div className="px-2 py-2 text-[11px] text-zinc-200">{color.hex}</div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-sm text-zinc-500">Click on the image to start collecting colors.</div>
            )}
          </div>
        </section>
      </div>

      {copied && (
        <div className="fixed bottom-4 right-4 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-3 py-2 text-xs text-cyan-100">
          Copied: {copied}
        </div>
      )}
    </main>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-xl border border-zinc-700/70 bg-zinc-950/70 p-4">
      <div className="truncate text-xs uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="mt-1 truncate text-lg font-semibold text-zinc-100">{value}</div>
    </div>
  );
}
