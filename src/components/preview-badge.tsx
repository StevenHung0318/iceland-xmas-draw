"use client";

import { useState } from "react";

import { api, ApiError } from "@/lib/client";

export function PreviewBadge() {
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function seed() {
    setPending(true);
    setNote(null);
    try {
      const result = await api<{ ok: true; signedIn: boolean; createdSteven: boolean }>("/api/preview/seed", {
        method: "POST",
        body: "{}",
      });
      setNote(result.signedIn ? "已載入 5 人，你還是登入中的 Steven" : result.createdSteven ? "已建立 5 人，新帳號用 1357 登入" : "已補上模擬成員。新成員用 1357；Steven 維持原本的密碼");
      window.dispatchEvent(new Event("santa-reload"));
    } catch (error) {
      setNote(error instanceof ApiError ? error.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="preview-bar">
      <p className="preview-badge" data-testid="preview-badge">預覽測試模式</p>
      <button type="button" className="preview-seed" data-testid="preview-seed" disabled={pending} onClick={() => void seed()}>
        {pending ? "載入中" : "載入模擬 5 人測試資料"}
      </button>
      <p className="preview-note">{note ?? "新成員登入碼 1357。已登入的 Steven 會留在原帳號。"}</p>
    </div>
  );
}
