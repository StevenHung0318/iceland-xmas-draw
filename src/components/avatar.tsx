"use client";

import { personColor, personInitial } from "@/lib/avatar";
import type { PublicPerson } from "@/lib/hub-types";

export function Avatar({
  person,
  name,
  size = 32,
}: {
  person?: PublicPerson | null;
  name?: string;
  size?: number;
}) {
  const label = person?.nickname || name || "?";
  const initial = person?.initial || personInitial(label);
  const color = person?.color || personColor(label);
  const style = { width: size, height: size, background: color };
  if (person?.avatar) {
    return <img className="avatar" src={person.avatar} alt="" style={style} />;
  }
  return (
    <span className="avatar" style={style} aria-hidden="true">
      {initial}
    </span>
  );
}

export async function compressImage(file: File, edge: number, quality: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  if (edge === bitmap.width && edge === bitmap.height) {
    canvas.width = edge;
    canvas.height = edge;
    context.drawImage(bitmap, 0, 0, edge, edge);
  } else if (edge === 160) {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    canvas.width = 160;
    canvas.height = 160;
    context.drawImage(bitmap, sx, sy, side, side, 0, 0, 160, 160);
  } else {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  bitmap.close();
  let url = canvas.toDataURL("image/jpeg", quality);
  if (url.length > (edge === 160 ? 56_000 : 220_000)) url = canvas.toDataURL("image/jpeg", 0.62);
  return url;
}
