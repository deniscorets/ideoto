type Area = { x: number; y: number; width: number; height: number };

async function open(file: File) {
  return createImageBitmap(file).catch(() => {
    throw new Error("Не удалось открыть этот файл. Выберите изображение JPEG, PNG или WebP.");
  });
}
function draw(image: ImageBitmap, { x, y, width, height }: Area, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  image.close();
  return (type: string, quality?: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
}
async function send(blob: Blob | null) {
  const response = blob && (await fetch("/api/files", { method: "POST", body: blob }).catch(() => null));
  if (!response?.ok) throw new Error("Не удалось загрузить изображение. Попробуйте ещё раз.");
  return ((await response.json()) as { url: string }).url;
}

/** Cuts out the area if there is one, scales the picture down in the browser, uploads it and returns its address. */
export async function upload(file: File, max: number, area?: Area) {
  const image = await open(file), from = area ?? { x: 0, y: 0, width: image.width, height: image.height };
  return send(await draw(image, from, Math.min(1, max / Math.max(from.width, from.height)))("image/jpeg", 0.86));
}

// The size is limited by area, so that a long screenshot of a page stays readable.
const mostPixels = 6_500_000, mostSide = 12_000, good = 1_500_000, most = 2_800_000;
/** Uploads a picture of a record and returns its id. Screenshots stay sharp, and what a photo tells about the place goes. */
export async function uploadPicture(file: File) {
  const image = await open(file), { width, height } = image;
  const as = draw(image, { x: 0, y: 0, width, height }, Math.min(1, Math.sqrt(mostPixels / (width * height)), mostSide / Math.max(width, height)));
  let blob = file.type === "image/png" ? await as("image/png") : null;
  if (!blob || blob.size > good) for (const quality of [0.9, 0.8, 0.6, 0.4]) if ((blob = await as("image/jpeg", quality)) && blob.size <= most) break;
  return (await send(blob)).split("/").pop()!;
}
