"use client";

import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";

const STORAGE_KEY = "nexora.sidebarWidth.v1";
const DEFAULT_WIDTH = 320;
function clampWidth(value: number) {
  const max = Math.max(240, Math.min(420, Math.floor(window.innerWidth * 0.32)));
  return Math.min(max, Math.max(240, value));
}

export default function SidebarResizeHandle() {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const preferredWidth = useRef(DEFAULT_WIDTH);
  const drag = useRef<{ x: number; width: number } | null>(null);
  useEffect(() => {
    let saved = DEFAULT_WIDTH;
    try {
      const value = Number(localStorage.getItem(STORAGE_KEY));
      if (Number.isFinite(value) && value >= 240 && value <= 420) saved = value;
    } catch { /* Storage may be blocked; resizing still works. */ }
    preferredWidth.current = saved;
    setWidth(clampWidth(saved));
    const resize = () => setWidth(clampWidth(preferredWidth.current));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--tf-sidebar-width", `${width}px`);
  }, [width]);
  function changeWidth(value: number) {
    const next = clampWidth(value); preferredWidth.current = next; setWidth(next);
    try { localStorage.setItem(STORAGE_KEY, String(next)); } catch { /* Optional persistence. */ }
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    drag.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) changeWidth(drag.current.width + event.clientX - drag.current.x);
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    changeWidth(event.key === "Home" ? 240 : event.key === "End" ? 420 : width + (event.key === "ArrowRight" ? 16 : -16));
  }
  return <div className="tf-sidebar-resize" role="separator" aria-label="Resize navigation sidebar" aria-orientation="vertical"
    aria-valuemin={240} aria-valuemax={420} aria-valuenow={width} tabIndex={0}
    title="Drag to resize · arrow keys adjust · double-click resets"
    onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}
    onLostPointerCapture={() => { drag.current = null; }} onKeyDown={keyboard}
    onDoubleClick={() => changeWidth(DEFAULT_WIDTH)}><span /></div>;
}
