import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface LogoPreviewProps {
  className?: string;
  imgClassName?: string;
}

export const LogoPreview: React.FC<LogoPreviewProps> = ({
  className = '',
  imgClassName = 'w-full h-full object-cover',
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        title="Click to preview logo"
        aria-label="Preview PP Man Studio logo"
        className={className}
      >
        <img src="/pp-man.jpg" alt="PP Man Studio" className={`${imgClassName} dark:hidden`} />
        <img src="/pp-man-dark.jpg" alt="PP Man Studio" className={`${imgClassName} hidden dark:block`} />
      </button>
      {createPortal(
        <dialog
          ref={dialogRef}
          aria-label="PP Man Studio logo preview"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) dialogRef.current?.close();
          }}
          className="bg-transparent p-0 m-auto max-w-[92vw] max-h-[92dvh] overflow-visible backdrop:bg-black/80 backdrop:backdrop-blur-sm focus:outline-none"
        >
          <div className="relative">
            <img
              src="/pp-man.jpg"
              alt="PP Man Studio"
              className="block dark:hidden w-[min(86vw,86dvh,760px)] h-[min(86vw,86dvh,760px)] object-contain rounded-3xl shadow-2xl"
            />
            <img
              src="/pp-man-dark.jpg"
              alt="PP Man Studio"
              className="hidden dark:block w-[min(86vw,86dvh,760px)] h-[min(86vw,86dvh,760px)] object-contain rounded-3xl shadow-2xl"
            />
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close logo preview"
              className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </dialog>,
        document.body
      )}
    </>
  );
};
