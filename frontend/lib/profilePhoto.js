// Leave room for multipart headers and the other profile fields on small upload gateways.
const PHOTO_BUDGET = 768 * 1024;

function encode(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

export async function prepareProfilePhoto(file) {
  if (!file.size) throw new Error("Your profile photo is empty. Choose another photo.");
  if (file.size >= 10 * 1024 * 1024) throw new Error("Choose a profile photo under 10 MB.");

  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      // Cloudinary can read HEIC even on browsers without a native decoder.
      if (["image/heic", "image/heif"].includes(file.type)) return file;
      throw new Error("This photo couldn't be opened. Choose a valid JPG, PNG or WebP image.");
    }
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (file.size <= PHOTO_BUDGET && longest <= 1280) return file;

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser couldn't prepare this photo. Try a smaller JPG.");
    for (const [edge, quality] of [[1280, 0.88], [1024, 0.82], [800, 0.76]]) {
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let blob = await encode(canvas, "image/webp", quality);
      // Some browsers return PNG when WebP encoding isn't supported.
      if (blob?.type !== "image/webp") {
        context.globalCompositeOperation = "destination-over";
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        blob = await encode(canvas, "image/jpeg", quality);
      }
      if (!blob?.size || blob.size > PHOTO_BUDGET) continue;
      if (blob.size >= file.size) return file;
      const extension = blob.type === "image/webp" ? "webp" : "jpg";
      return new File([blob], `profile.${extension}`, { type: blob.type });
    }
    if (file.size <= PHOTO_BUDGET) return file;
    throw new Error("This photo couldn't be reduced enough for upload. Try a smaller JPG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
