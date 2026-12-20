import { useEffect, useRef } from 'react';
import { Download, X } from 'lucide-react';

export default function ImageLightbox({ image, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (image && !dialog.open) {
      dialog.showModal();
    } else if (!image && dialog.open) {
      dialog.close();
    }
  }, [image]);

  if (!image) return null;

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={handleBackdropClick}
      aria-label={`Image preview: ${image.name}`}
      className="lightbox-dialog"
    >
      <div className="relative flex flex-col items-center gap-3 p-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#111513]/85 border border-white/15 px-3.5 py-2 text-white backdrop-blur-md">
          <span className="truncate text-xs sm:text-sm font-medium">
            {image.name}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {image.downloadable && (
              <a
                href={image.src}
                download={image.name}
                aria-label={`Download ${image.name}`}
                className="inline-flex min-h-9 sm:min-h-0 items-center gap-1.5 rounded-lg bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-2.5 py-1.5 text-xs font-medium text-white transition-colors"
              >
                <Download size={13} strokeWidth={2} />
                <span>Download</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        <img
          src={image.src}
          alt={image.name}
          className="max-h-[75dvh] max-w-[92vw] rounded-xl border border-white/10 bg-black/40 object-contain shadow-2xl"
        />
      </div>
    </dialog>
  );
}

