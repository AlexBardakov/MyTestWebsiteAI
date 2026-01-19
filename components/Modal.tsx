import React from "react";

export default function Modal({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-60 flex items-center justify-center">
      <div className="bg-white p-8 rounded-2xl min-w-[320px] max-w-full relative shadow-lg">
        <button
          onClick={onClose}
          className="absolute right-4 top-3 text-black text-xl hover:text-gold"
          aria-label="Закрыть"
        >
          ×
        </button>
        {children}
      </div>
    </div>
  );
}