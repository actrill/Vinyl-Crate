// Take a photo or choose one from the gallery. On the phone this uses the
// Capacitor Camera plugin; in a desktop browser, a file picker.
import { Capacitor } from '@capacitor/core';

function filePicker(capture: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (capture) input.setAttribute('capture', 'environment');
    input.onchange = () => { const f = input.files?.[0]; resolve(f ? URL.createObjectURL(f) : null); };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** A displayable URL for the chosen photo, or null if cancelled. */
export async function pickPhoto(from: 'camera' | 'gallery'): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return filePicker(from === 'camera');
  const { Camera } = await import('@capacitor/camera');
  try {
    if (from === 'camera') {
      const r = await Camera.takePhoto({ quality: 92, correctOrientation: true, editable: 'no', saveToGallery: false });
      return r.webPath ?? null;
    }
    const r = await Camera.chooseFromGallery({ limit: 1 });
    return r.results[0]?.webPath ?? null;
  } catch {
    return null; // cancelled or permission refused
  }
}
