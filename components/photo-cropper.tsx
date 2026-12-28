"use client";

import { useEffect, useState } from "react";
import { IconPhoto } from "@tabler/icons-react";
import Cropper, { type Area } from "react-easy-crop";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

const maxZoom = 5;

/** Lets the user move and scale a picture inside a frame. onSave gets the chosen area in the picture's own pixels. */
export function PhotoCropper({ file, title, aspect = 1, onClose, onSave }: { file: File; title: string; aspect?: number; onClose: () => void; onSave: (area: Area) => Promise<void> }) {
  const [src, setSrc] = useState<string>();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setSrc(String(reader.result));
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      {/* The cropper measures itself on opening, so the window must not grow in. */}
      <DialogContent className={cn("data-open:zoom-in-100", aspect > 1 && "sm:max-w-xl")}>
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
          <DialogDescription>Подвиньте фото и подберите масштаб.</DialogDescription>
        </DialogHeader>
        <div style={{ aspectRatio: aspect }} className={cn("relative mx-auto w-full touch-none overflow-hidden rounded-xl bg-black", aspect === 1 && "max-w-[320px]")}>
          {src && !error && (
            <Cropper image={src} crop={crop} zoom={zoom} minZoom={1} maxZoom={maxZoom} aspect={aspect} cropShape={aspect === 1 ? "round" : "rect"} showGrid={false} objectFit="cover"
              onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, pixels) => setArea(pixels)}
              mediaProps={{ onError: () => setError("Не удалось открыть этот файл. Выберите фотографию JPEG, PNG или WebP.") }} />
          )}
        </div>
        <div className="mx-auto flex w-full max-w-[320px] items-center gap-3 py-1 text-muted-foreground">
          <IconPhoto className="size-4 shrink-0" />
          <Slider aria-label="Масштаб" min={1} max={maxZoom} step={0.01} value={[zoom]} onValueChange={([z]) => setZoom(z)} className="h-11" />
          <IconPhoto className="size-6 shrink-0" />
        </div>
        {error && <FieldError>{error}</FieldError>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose} className="h-11 text-base">Отмена</Button>
          <Button disabled={busy || !area || !!error} className="h-11 text-base font-semibold" onClick={async () => {
            setBusy(true);
            try {
              await onSave(area!);
              onClose();
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}>{busy ? "Сохраняю" : "Сохранить"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
