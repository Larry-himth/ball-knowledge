"use client";

import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import { usePathname } from "next/navigation";

type ViewerSession = { user: { role: "admin" | "voter"; displayName?: string } | null };
type AudioSettings = {
  tracks: string[];
  categoryTracks: Record<string, string>;
  drumRollUrl: string | null;
  winnerSoundUrl: string | null;
};
type AudioCue = "drum" | "winner";

const emptySettings: AudioSettings = { tracks: [], categoryTracks: {}, drumRollUrl: null, winnerSoundUrl: null };

export function HiddenAudio() {
  const pathname = usePathname();
  const players = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const cueAudio = useRef<HTMLAudioElement>(null);
  const cueSettings = useRef<AudioSettings>(emptySettings);
  const settingsRef = useRef<AudioSettings>(emptySettings);
  const desiredSource = useRef<string | null>(null);
  const activeIndex = useRef(0);
  const fadeTimer = useRef<number | null>(null);
  const fadeSequence = useRef(0);
  const sessionVersion = useRef(0);
  const mutedRef = useRef(false);
  const canPlayRef = useRef(false);
  const [tracks, setTracks] = useState<string[]>([]);
  const [categoryTracks, setCategoryTracks] = useState<Record<string, string>>({});
  const [trackIndex, setTrackIndex] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isVoter, setIsVoter] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const isAdminPage = pathname === "/control-room" || pathname.startsWith("/control-room/") || pathname === "/admin";
  const canPlay = isVoter && !isAdminPage;
  useEffect(() => {
    canPlayRef.current = canPlay;
  }, [canPlay]);

  const syncSession = useCallback(async () => {
    const version = ++sessionVersion.current;
    try {
      const sessionResponse = await fetch("/api/session", { cache: "no-store" });
      if (!sessionResponse.ok) throw new Error("Session check failed.");
      const session = await sessionResponse.json() as ViewerSession;
      if (version !== sessionVersion.current) return;
      if (session.user?.role !== "voter" || pathname === "/control-room" || pathname.startsWith("/control-room/") || pathname === "/admin") {
        setIsVoter(false);
        settingsRef.current = emptySettings;
        cueSettings.current = emptySettings;
        setTracks([]);
        setCategoryTracks({});
        players.current.forEach((audio) => audio?.pause());
        return;
      }

      const audioResponse = await fetch("/api/ceremony-audio", { cache: "no-store" });
      if (!audioResponse.ok) throw new Error("Audio settings could not be loaded.");
      const settings = await audioResponse.json() as AudioSettings;
      if (version !== sessionVersion.current) return;
      settingsRef.current = settings;
      cueSettings.current = settings;
      setTracks(settings.tracks);
      setCategoryTracks(settings.categoryTracks ?? {});
      setTrackIndex((index) => Math.min(index, Math.max(settings.tracks.length - 1, 0)));
      setIsVoter(true);
    } catch {
      if (version !== sessionVersion.current) return;
      setIsVoter(false);
      settingsRef.current = emptySettings;
      cueSettings.current = emptySettings;
      setTracks([]);
      setCategoryTracks({});
      players.current.forEach((audio) => audio?.pause());
    }
  }, [pathname]);

  const transitionTo = useCallback((source: string | null) => {
    desiredSource.current = source;
    const outgoing = players.current[activeIndex.current];
    if (source && outgoing?.getAttribute("src") === source && !outgoing.paused) return;
    if (fadeTimer.current !== null) {
      window.clearInterval(fadeTimer.current);
      fadeTimer.current = null;
    }
    const sequence = ++fadeSequence.current;
    if (!source) {
      players.current.forEach((audio) => audio?.pause());
      return;
    }

    const incomingIndex = 1 - activeIndex.current;
    const incoming = players.current[incomingIndex];
    if (!incoming) return;
    incoming.pause();
    incoming.src = source;
    incoming.currentTime = 0;
    incoming.volume = 0;
    incoming.muted = mutedRef.current;
    void incoming.play().then(() => {
      if (sequence !== fadeSequence.current) {
        incoming.pause();
        return;
      }
      activeIndex.current = incomingIndex;
      if (!outgoing || outgoing.paused) {
        incoming.volume = 1;
        outgoing?.pause();
        return;
      }
      const startedAt = performance.now();
      const outgoingVolume = outgoing.volume;
      fadeTimer.current = window.setInterval(() => {
        if (sequence !== fadeSequence.current) {
          if (fadeTimer.current !== null) window.clearInterval(fadeTimer.current);
          fadeTimer.current = null;
          return;
        }
        const progress = Math.min((performance.now() - startedAt) / 2200, 1);
        incoming.volume = progress;
        outgoing.volume = outgoingVolume * (1 - progress);
        if (progress === 1) {
          outgoing.pause();
          fadeTimer.current && window.clearInterval(fadeTimer.current);
          fadeTimer.current = null;
        }
      }, 40);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    setIsMuted(localStorage.getItem("rant-awards-muted") === "true");
    const updateMute = () => {
      const muted = localStorage.getItem("rant-awards-muted") === "true";
      mutedRef.current = muted;
      setIsMuted(muted);
    };
    const handleSessionChange = () => void syncSession();
    const handleCategoryChange = (event: Event) => {
      const categoryId = (event as CustomEvent<string | null>).detail;
      setSelectedCategory(categoryId);
    };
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
      if (canPlayRef.current && desiredSource.current) transitionTo(desiredSource.current);
    };
    const refresh = window.setInterval(() => void syncSession(), 5 * 60 * 1000);
    window.addEventListener("rant-session-change", handleSessionChange);
    window.addEventListener("rant-category-audio", handleCategoryChange);
    window.addEventListener("rant-ceremony-cue", handleCue);
    window.addEventListener("pointerdown", retryPlayback, { passive: true });
    window.addEventListener("keydown", retryPlayback);
    window.addEventListener("storage", updateMute);
    void syncSession();
    return () => {
      window.clearInterval(refresh);
      if (fadeTimer.current !== null) window.clearInterval(fadeTimer.current);
      window.removeEventListener("rant-session-change", handleSessionChange);
      window.removeEventListener("rant-category-audio", handleCategoryChange);
      window.removeEventListener("rant-ceremony-cue", handleCue);
      window.removeEventListener("pointerdown", retryPlayback);
      window.removeEventListener("keydown", retryPlayback);
      window.removeEventListener("storage", updateMute);
    };
  }, [syncSession, transitionTo]);

  useEffect(() => {
    mutedRef.current = isMuted;
    players.current.forEach((audio) => {
      if (audio) audio.muted = isMuted;
    });
    if (cueAudio.current) cueAudio.current.muted = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (!canPlay) {
      transitionTo(null);
      return;
    }
    const source = categoryTracks[selectedCategory ?? ""] ?? tracks[trackIndex] ?? null;
    transitionTo(source);
  }, [canPlay, categoryTracks, selectedCategory, trackIndex, tracks, transitionTo]);

  function toggleMute() {
    const nextMuted = !isMuted;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    localStorage.setItem("rant-awards-muted", String(nextMuted));
  }

  function onTrackEnded(event: SyntheticEvent<HTMLAudioElement>) {
    if (players.current[activeIndex.current] !== event.currentTarget) return;
    const categoryTrack = categoryTracks[selectedCategory ?? ""];
    if (categoryTrack && event.currentTarget.getAttribute("src") === categoryTrack) return;
    if (tracks.length > 1) setTrackIndex((index) => (index + 1) % tracks.length);
    else if (tracks.length === 1) {
      event.currentTarget.currentTime = 0;
      void event.currentTarget.play().catch(() => undefined);
    }
  }

  return (
    <>
      <div className="sr-only" aria-hidden="true">
        <audio ref={(audio) => { players.current[0] = audio; }} preload="auto" onEnded={onTrackEnded} />
        <audio ref={(audio) => { players.current[1] = audio; }} preload="auto" onEnded={onTrackEnded} />
        <audio ref={cueAudio} preload="auto" />
      </div>
      {canPlay && (
        <div className="user-audio-control">
          <button className="button button-secondary button-small" type="button" onClick={toggleMute} aria-pressed={isMuted}>
            {isMuted ? "Unmute sound" : "Mute sound"}
          </button>
        </div>
      )}
    </>
  );
}
