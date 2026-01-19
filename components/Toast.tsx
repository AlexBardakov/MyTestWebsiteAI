import React, { useEffect } from "react";

// type = "success" | "error" | "info"
export default function Toast({ message, onClose, type = "success", duration = 2000 }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  let style = "bg-gold text-black";
  if (type === "error") style = "bg-red-500 text-white";
  if (type === "info") style = "bg-blue-500 text-white";

  return (
    <div className={`fixed top-8 left-1/2 -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl font-semibold z-50 ${style}`}>
      {message}
    </div>
  );
}