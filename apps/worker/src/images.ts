import { IMAGE_MAX_BYTES } from "@yatma/contracts/images";

export function imagePrefix(userId: string): string {
  return `accounts/${encodeURIComponent(userId)}/images/`;
}

/** Validate the actual bytes as well as the declared type before storing an image. */
export function decodeImage(base64: string, contentType: string): Uint8Array {
  if (base64.length > Math.ceil(IMAGE_MAX_BYTES / 3) * 4) throw new Error("image_too_large");
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  if (!bytes.length || bytes.length > IMAGE_MAX_BYTES) throw new Error("image_too_large");
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  if (
    !(
      (contentType === "image/png" && png) ||
      (contentType === "image/jpeg" && jpeg) ||
      (contentType === "image/webp" && webp)
    )
  ) {
    throw new Error("unsupported_image");
  }
  return bytes;
}

export function encodeImage(bytes: Uint8Array): string {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(binary);
}
