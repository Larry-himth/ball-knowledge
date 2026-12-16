export function isDirectAudioUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && /\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|mp4)$/i.test(url.pathname);
  } catch {
    return false;
  }
}
