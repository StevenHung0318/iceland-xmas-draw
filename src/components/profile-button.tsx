"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Avatar } from "@/components/avatar";
import { cachedSelfAvatar } from "@/lib/avatar-cache";
import { ApiError } from "@/lib/client";

import { Modal } from "./modal";
import { saveHub, useHub } from "./use-hub";

function subscribeAvatarCache() {
  return () => {};
}

export function ProfileButton() {
  const { hub, setHub } = useHub();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const stored = useSyncExternalStore(subscribeAvatarCache, cachedSelfAvatar, () => null);
  const photo = hub ? hub.me.avatar : stored;

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2500);
  }

  return (
    <>
      <button type="button" className="profile-slot" aria-label="個人資料" data-testid="profile-button" onClick={() => setOpen(true)}>
        {photo ? (
          <img className="avatar" src={photo} alt="" />
        ) : (
          <Avatar person={hub?.me} name={hub?.me.nickname ?? "我"} size={40} />
        )}
      </button>
      {open ? (
        <ProfileModal
          nickname={hub?.me.nickname ?? ""}
          onClose={() => setOpen(false)}
          onSaved={(next, message) => {
            setHub(next);
            flash(message);
            window.dispatchEvent(new Event("santa-reload"));
          }}
        />
      ) : null}
      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </>
  );
}

function ProfileModal({
  nickname,
  onClose,
  onSaved,
}: {
  nickname: string;
  onClose: () => void;
  onSaved: (next: Awaited<ReturnType<typeof saveHub>>, message: string) => void;
}) {
  const [name, setName] = useState(nickname);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      onSaved(await saveHub("/api/hub/profile", { nickname: name }), "暱稱已更新 ✓");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title="個人資料" onClose={onClose} testId="profile-modal">
      <form onSubmit={(event) => void saveName(event)}>
        <label className="label" htmlFor="profile-name">暱稱</label>
        <input id="profile-name" className="field" maxLength={16} value={name} onChange={(event) => setName(event.target.value)} required />
        <button className="btn btn-ink btn-block mt-3" type="submit" disabled={pending}>{pending ? "儲存中" : "修改暱稱"}</button>
      </form>
      <label className="btn btn-line btn-block mt-3" htmlFor="profile-file">選擇照片</label>
      <input id="profile-file" className="sr-only" type="file" accept="image/*" onChange={(event) => {
        const next = event.target.files?.[0] ?? null;
        event.target.value = "";
        setFile(next);
        setError(null);
      }} />
      {file ? (
        <Cropper
          file={file}
          pending={pending}
          onCancel={() => setFile(null)}
          onSave={async (image) => {
            setPending(true);
            setError(null);
            try {
              onSaved(await saveHub("/api/hub/profile", { image }), "大頭貼已更新 ✓");
              setFile(null);
            } catch (caught) {
              setError(caught instanceof ApiError ? caught.message : "這張沒辦法用");
            } finally {
              setPending(false);
            }
          }}
        />
      ) : null}
      {error ? <p className="mt-3 text-sm text-[#8e1515]" role="alert">{error}</p> : null}
    </Modal>
  );
}

function Cropper({
  file,
  pending,
  onCancel,
  onSave,
}: {
  file: File;
  pending: boolean;
  onCancel: () => void;
  onSave: (image: string) => Promise<void>;
}) {
  const view = 260;
  const [url, setUrl] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const cover = view / Math.min(natural.w, natural.h);
  const width = natural.w * cover * zoom;
  const height = natural.h * cover * zoom;

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: pan.x, oy: pan.y };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)), zoom };
      drag.current = null;
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));
      const next = Math.min(3, Math.max(1, pinch.current.zoom * (distance / pinch.current.distance)));
      setZoom(next);
      return;
    }
    if (!drag.current || drag.current.id !== event.pointerId) return;
    setPan({ x: drag.current.ox + event.clientX - drag.current.x, y: drag.current.oy + event.clientY - drag.current.y });
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (drag.current?.id === event.pointerId) drag.current = null;
    if (pointers.current.size < 2) pinch.current = null;
  }

  function apply() {
    const image = imgRef.current;
    if (!image) return;
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = 200 / view;
    const left = (view - width) / 2 + pan.x;
    const top = (view - height) / 2 + pan.y;
    context.drawImage(image, left * scale, top * scale, width * scale, height * scale);
    let data = canvas.toDataURL("image/jpeg", 0.82);
    if (data.length > 56_000) data = canvas.toDataURL("image/jpeg", 0.62);
    void onSave(data);
  }

  return (
    <div className="mt-4" data-testid="avatar-cropper">
      <div
        className="crop-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {url ? (
          <img
            ref={imgRef}
            src={url}
            alt=""
            draggable={false}
            onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
            style={{ width, height, transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))` }}
          />
        ) : null}
        <div className="crop-mask" />
      </div>
      <label className="label mt-3" htmlFor="avatar-zoom">縮放</label>
      <input id="avatar-zoom" className="zoom-range" type="range" min={1} max={3} step={0.01} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-line" onClick={onCancel}>取消</button>
        <button type="button" className="btn btn-ink" disabled={pending} onClick={apply}>{pending ? "儲存中" : "套用並儲存"}</button>
      </div>
    </div>
  );
}
