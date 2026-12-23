import type { SharePayload } from "../types.ts";
import { parseShare } from "./schema.ts";

const SHARE_PREFIX = "#visi=";

/** Encode a JSON object into a compact URL-safe base64 string (UTF-8 safe). */
export function encodeSharePayload(payload: SharePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decode a URL-safe base64 string back into a SharePayload, or null if invalid. */
export function decodeSharePayload(encoded: string): SharePayload | null {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((encoded.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return parseShare(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export function buildShareUrl(payload: SharePayload): string {
  const hash = `${SHARE_PREFIX}${encodeSharePayload(payload)}`;
  const origin = window.location.origin;
  if (!origin || origin === "null") return hash;
  return `${origin}${window.location.pathname}${hash}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below for sandboxed iframes
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export const hasShareHash = () => window.location.hash.startsWith(SHARE_PREFIX);

export const clearShareHash = () =>
  window.history.replaceState(null, "", window.location.pathname + window.location.search);

export function readShareFromHash(): SharePayload | null {
  return hasShareHash() ? decodeSharePayload(window.location.hash.slice(SHARE_PREFIX.length)) : null;
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** The file's JSON, or undefined when it is not JSON. */
export async function readJsonFile(file: File): Promise<unknown> {
  try {
    return JSON.parse(await file.text());
  } catch {
    return undefined;
  }
}
