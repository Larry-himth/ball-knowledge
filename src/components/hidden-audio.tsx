"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ViewerSession = { user: { role: "admin" | "voter"; displayName?: string } | null };
type AudioSettings = { tracks: string[]; drumRollUrl: string | null; winnerSoundUrl: string | null };
type AudioCue = "drum" | "winner";

export function HiddenAudio() {
  const background = useRef<HTMLAudioElement>(null);
  const cueAudio = useRef<HTMLAudioElement>(null);
  const cueSettings = useRef<AudioSettings>({ tracks: [], drumRollUrl: null, winnerSoundUrl: null });
  const tracksRef = useRef<string[]>([]);
  const requestVersion = useRef(0);
  const [tracks, setTracks] = useState<string[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isVoter, setIsVoter] = useState(false);

  const syncSession = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const sessionResponse = await fetch("/api/session", { cache: "no-store" });
      if (!sessionResponse.ok) throw new Error("Session check failed.");
      const session = await sessionResponse.json() as ViewerSession;
      if (version !== requestVersion.current) return;
      if (session.user?.role !== "voter") {
        setIsVoter(false);
        tracksRef.current = [];
        setTracks([]);
        cueSettings.current = { tracks: [], drumRollUrl: null, winnerSoundUrl: null };
        background.current?.pause();
        return;
      }

      const audioResponse = await fetch("/api/ceremony-audio", { cache: "no-store" });
      if (!audioResponse.ok) throw new Error("Audio settings could not be loaded.");
      const settings = await audioResponse.json() as AudioSettings;
      if (version !== requestVersion.current) return;
      cueSettings.current = settings;
      if (JSON.stringify(tracksRef.current) !== JSON.stringify(settings.tracks)) {
        tracksRef.current = settings.tracks;
        setTracks(settings.tracks);
        setTrackIndex(0);
      }
      setIsVoter(true);
    } catch {
      if (version !== requestVersion.current) return;
      setIsVoter(false);
      tracksRef.current = [];
      setTracks([]);
      cueSettings.current = { tracks: [], drumRollUrl: null, winnerSoundUrl: null };
      background.current?.pause();
    }
  }, []);

  useEffect(() => {
    void syncSession();
    const handleSessionChange = () => void syncSession();
    const handleCue = (event: Event) => {
      const cue = (event as CustomEvent<AudioCue>).detail;
      const src = cue === "winner" ? cueSettings.current.winnerSoundUrl : cueSettings.current.drumRollUrl;
      const audio = cueAudio.current;
      if (!src || !audio) return;
      audio.src = src;
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    };
    const retryPlayback = () => {
      const audio = background.current;
      if (audio && tracksRef.current.length && audio.paused) void audio.play().catch(() => undefined);
    };
    const refresh = window.setInterval(() => void syncSession(), 5 * 60 * 1000);
    window.addEventListener("rant-session-change", handleSessionChange);
    window.addEventListener("rant-ceremony-cue", handleCue);
    window.addEventListener("pointerdown", retryPlayback, { passive: true });
    window.addEventListener("keydown", retryPlayback);
    return () => {
      window.clearInterval(refresh);
      window.removeEventListener("rant-session-change", handleSessionChange);
      window.removeEventListener("rant-ceremony-cue", handleCue);
      window.removeEventListener("pointerdown", retryPlayback);
      window.removeEventListener("keydown", retryPlayback);
    };
  }, [syncSession]);

  useEffect(() => {
    const audio = background.current;
    if (!isVoter || !audio || !tracks.length) {
      audio?.pause();
      return;
    }
    audio.src = tracks[trackIndex] ?? tracks[0];
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  }, [isVoter, trackIndex, tracks]);

  function nextTrack() {
    if (tracks.length <= 1) {
      const audio = background.current;
      if (audio) {
        audio.currentTime = 0;
        void audio.play().catch(() => undefined);
      }
      return;
    }
    setTrackIndex((index) => (index + 1) % tracks.length);
  }

  return (
    <div className="sr-only" aria-hidden="true">
      <audio ref={background} preload="auto" onEnded={nextTrack} />
      <audio ref={cueAudio} preload="auto" />
    </div>
  );
}
