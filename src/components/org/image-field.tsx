"use client";

import { useState } from "react";
import { AvatarUploader } from "@/components/avatar-uploader";

/**
 * Bilduppladdning i ett vanligt <form>: återanvänder AvatarUploader
 * (beskärning + /api/upload) och lägger URL:en i ett dolt fält.
 */
export function ImageField({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string | null }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  return (
    <div>
      <AvatarUploader label={label} value={url} onChange={setUrl} />
      <input type="hidden" name={name} value={url} />
    </div>
  );
}
