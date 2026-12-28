import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function UserAvatar({ name, image, size }: { name: string; image?: string | null; size: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <Avatar style={{ width: size, height: size }}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback className="bg-primary font-semibold text-primary-foreground" style={{ fontSize: size * 0.38 }}>{initials || "?"}</AvatarFallback>
    </Avatar>
  );
}
