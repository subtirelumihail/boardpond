import { isTauri } from './env';

export interface SaveFileOptions {
  defaultName: string;
  data: Blob | string;
  filter: { name: string; extensions: string[] };
}

/** Save a file: native "Save as" dialog on desktop, a download in the browser. Returns false if cancelled. */
export async function saveFile({ defaultName, data, filter }: SaveFileOptions): Promise<boolean> {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data;
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const path = await save({ defaultPath: defaultName, filters: [filter] });
    if (!path) return false;
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    return true;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** Let the user pick a file and return its text. Works in browser and Tauri webviews. */
export function pickTextFile(accept: string): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? await file.text() : null);
    };
    input.click();
  });
}

export function safeFileName(name: string, fallback = 'untitled'): string {
  return (name.trim() || fallback).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);
}
