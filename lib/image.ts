type Area = { x: number; y: number; width: number; height: number };

/** Cuts out the area if there is one, scales the picture down in the browser, uploads it and returns its address. */
export async function upload(file: File, max: number, area?: Area) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("Не удалось открыть этот файл. Выберите фотографию JPEG, PNG или WebP.");
  });
  const { x, y, width: w, height: h } = area ?? { x: 0, y: 0, width: image.width, height: image.height };
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
  const response = blob && (await fetch("/api/files", { method: "POST", body: blob }).catch(() => null));
  if (!response?.ok) throw new Error("Не удалось загрузить фотографию. Попробуйте ещё раз.");
  return ((await response.json()) as { url: string }).url;
}
