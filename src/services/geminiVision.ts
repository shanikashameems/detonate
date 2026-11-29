import { DetectedObject } from '../types';

export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export function prepareImageFile(file: File, maxDisplayDimension = 1280): Promise<PreparedImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const { naturalWidth, naturalHeight } = img;
        const longestSide = Math.max(naturalWidth, naturalHeight);

        const visionScale = Math.min(1, 512 / longestSide);
        const visionW = Math.max(1, Math.round(naturalWidth * visionScale));
        const visionH = Math.max(1, Math.round(naturalHeight * visionScale));

        const visionCanvas = document.createElement('canvas');
        visionCanvas.width = visionW;
        visionCanvas.height = visionH;
        const vctx = visionCanvas.getContext('2d');
        if (!vctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not initialize vision compressor.'));
          return;
        }
        vctx.drawImage(img, 0, 0, visionW, visionH);
        const visionDataUrl = visionCanvas.toDataURL('image/jpeg', 0.65);
        const base64 = visionDataUrl.split(',')[1] ?? '';

        let dataUrl = visionDataUrl;
        if (longestSide > 512) {
          const displayScale = Math.min(1, maxDisplayDimension / longestSide);
          const displayW = Math.max(1, Math.round(naturalWidth * displayScale));
          const displayH = Math.max(1, Math.round(naturalHeight * displayScale));
          const displayCanvas = document.createElement('canvas');
          displayCanvas.width = displayW;
          displayCanvas.height = displayH;
          const dctx = displayCanvas.getContext('2d');
          if (dctx) {
            dctx.drawImage(img, 0, 0, displayW, displayH);
            dataUrl = displayCanvas.toDataURL('image/jpeg', 0.85);
          }
        }

        URL.revokeObjectURL(objectUrl);
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to decode the selected image file.'));
    };

    img.src = objectUrl;
  });
}

export async function detectDeskObjects(
  imageBase64: string,
  mimeType: string
): Promise<DetectedObject[]> {
  const response = await fetch('/api/detect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error
        : `Vision detection failed (${response.status}).`;
    throw new Error(message);
  }

  const items: DetectedObject[] = Array.isArray(payload?.objects) ? payload.objects : [];
  if (items.length === 0) {
    throw new Error('No distinct objects were detected. Try another angle or launch the Demo Desk.');
  }

  return items.map((item) => ({
    ...item,
    destroyed: false,
  }));
}
