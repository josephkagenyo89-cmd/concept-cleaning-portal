export const MAX_IMAGE_BYTES = 10 * 1024;

/**
 * Converts uploaded images to WebP and progressively reduces dimensions and
 * quality until the resulting file is at or below the storage limit.
 */
export async function compressImageUnderLimit(
  file: File,
  maxBytes = MAX_IMAGE_BYTES,
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file.");
  }

  if (typeof createImageBitmap !== "function") {
    throw new Error("This browser cannot compress images. Please use a modern browser.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is unavailable in this browser.");

    const maxDimension = Math.max(bitmap.width, bitmap.height);
    const dimensions = [1200, 960, 800, 640, 480, 360, 280, 220, 180, 144, 120, 96, 72, 64];
    const qualities = [0.82, 0.68, 0.55, 0.42, 0.32, 0.24, 0.17, 0.12, 0.09];

    for (const target of dimensions) {
      const scale = Math.min(1, target / maxDimension);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of qualities) {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (result) => result ? resolve(result) : reject(new Error("Image compression failed.")),
            "image/webp",
            quality,
          );
        });

        if (blob.type !== "image/webp") {
          throw new Error("WebP image compression is not supported by this browser.");
        }

        if (blob.size <= maxBytes) {
          const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
          return new File([blob], `${baseName}.webp`, {
            type: "image/webp",
            lastModified: Date.now(),
          });
        }
      }
    }

    throw new Error("This image could not be reduced to 10 KB. Try a simpler or smaller image.");
  } finally {
    bitmap.close();
  }
}
