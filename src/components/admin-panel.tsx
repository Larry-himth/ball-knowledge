"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { notifyToast } from "@/lib/notifications";

type Person = { id: string; name: string; photo_url: string | null };
type Category = { id: string; title: string; description: string; music_url: string | null; sort_order: number };
type SettingsForm = {
  votingDeadline: string;
  revealAt: string;
  ceremonyMusicTracks: string[];
  ceremonyMusicUrlDraft: string;
  ceremonyDrumRollUrl: string;
  ceremonyWinnerSoundUrl: string;
  allowVoteChanges: boolean;
  votingOpenOverride: "scheduled" | "open" | "closed";
  revealOverride: "scheduled" | "reveal" | "hidden";
  groupAccessCode: string;
  hasGroupAccessCode: boolean;
};
type Turnout = { registered: number; categories: { id: string; title: string; voted: number }[]; unfinished: string[] };

async function optimizeNomineePhoto(file: File): Promise<File> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1200 / image.naturalWidth, 1200 / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("This image could not be compressed.")), "image/webp", 0.82);
    });
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp", lastModified: file.lastModified });
  } finally {
    URL.revokeObjectURL(source);
  }
}

function PhotoPicker({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!busy && message) notifyToast(message, message === "Photo uploaded." ? "success" : "error");
  }, [busy, message]);

  async function upload(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size === 0 || file.size > 15 * 1024 * 1024) {
      setMessage("Choose an image smaller than 15 MB.");
      return;
    }

    setBusy(true);
    setMessage("Optimizing image…");
    try {
      const optimized = await optimizeNomineePhoto(file);
      if (optimized.size > 4 * 1024 * 1024) {
        throw new Error("This image is still too large after optimization. Try a smaller image.");
      }
      setMessage("Uploading image…");
      const formData = new FormData();
      formData.set("file", optimized);
      const response = await fetch("/api/admin/nominees/photo", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Photo upload failed.");
      onChange(result.photoUrl);
      setMessage("Photo uploaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Photo upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div
      className={`photo-dropzone ${dragging ? "photo-dropzone-active" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void upload(event.dataTransfer.files[0]);
      }}
      aria-label={`${label} photo upload area`}
    >
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={`Choose ${label.toLowerCase()} image`}
        onChange={(event) => void upload(event.currentTarget.files?.[0])}
      />
      {value && <img className="photo-preview" src={value} alt={`${label} preview`} />}
      <div className="photo-dropzone-content">
        <strong>{label}</strong>
        <span className="muted small">{busy ? message : "Drop an image here or choose a file · JPEG, PNG, WebP · optimized on upload"}</span>
        <button type="button" className="button button-secondary button-small" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? "Uploading…" : value ? "Change photo" : "Choose photo"}
        </button>
      </div>
      {message && <span className={`small ${busy ? "muted" : message === "Photo uploaded." ? "photo-upload-success" : "notice-error"}`} role={busy ? "status" : message === "Photo uploaded." ? "status" : "alert"}>{message}</span>}
      <div className="field photo-url-field">
        <label htmlFor={`photo-url-${fieldId}`}>Or use an image URL</label>
        <input
          id={`photo-url-${fieldId}`}
          className="input"
          type="url"
          placeholder="https://"
          value={value}
          onChange={(event) => { setMessage(""); onChange(event.target.value); }}
        />
      </div>
    </div>
  );
}

function AudioUpload({ label, onUpload, multiple = true }: { label: string; onUpload: (url: string) => void; multiple?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!busy && message) notifyToast(message, message.endsWith("uploaded.") ? "success" : "error");
  }, [busy, message]);

  async function upload(files: FileList | File[]) {
    const selected = Array.from(files);
    if (!multiple) selected.splice(1);
    if (!selected.length) return;
    setBusy(true);
    setMessage("");
    try {
      for (const file of selected) {
        if (file.size === 0 || file.size > 4 * 1024 * 1024) {
          throw new Error("Audio files must be smaller than 4 MB.");
        }
        const formData = new FormData();
        formData.set("file", file);
        const response = await fetch("/api/admin/ceremony-audio/upload", { method: "POST", body: formData });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Audio upload failed.");
        onUpload(result.audioUrl);
      }
      setMessage(`${selected.length} audio file${selected.length === 1 ? "" : "s"} uploaded.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Audio upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div
      className={`photo-dropzone ${dragging ? "photo-dropzone-active" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void upload(event.dataTransfer.files);
      }}
      aria-label={`${label} audio upload area`}
    >
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-wav,audio/ogg,audio/webm,audio/opus"
        multiple={multiple}
        aria-label={`Choose ${label.toLowerCase()} audio files`}
        onChange={(event) => void upload(event.currentTarget.files ?? [])}
      />
      <div className="photo-dropzone-content">
        <strong>{label}</strong>
        <span className="muted small">Drop audio files here or choose files · MP3, M4A, AAC, WAV, OGG, OPUS, WebM · max 4 MB each</span>
        <button type="button" className="button button-secondary button-small" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? "Uploading…" : "Choose audio"}
        </button>
      </div>
      {message && <span className={`small ${message.endsWith("uploaded.") ? "photo-upload-success" : "notice-error"}`} role="status">{message}</span>}
    </div>
  );
}

function toEATInput(value: string | null): string {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Kampala", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(value));
  return parts.replace(" ", "T");
}

function fromEATInput(value: string): string | null {
  return value ? new Date(`${value}:00+03:00`).toISOString() : null;
}

class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new RequestError(
      `The server returned an unexpected response (HTTP ${response.status}). Check the terminal for Supabase configuration or database errors.`,
      response.status,
    );
  }
  const errorMessage = result && typeof result === "object" && "error" in result && typeof result.error === "string"
    ? result.error
    : "The request could not be completed.";
  if (!response.ok) throw new RequestError(errorMessage, response.status);
  if (!result || typeof result !== "object") {
    throw new RequestError("The server returned an invalid response.", response.status);
  }
  return result as T;
}

function AdminLogin({ onLogin }: { onLogin: () => void }) {
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await request("/api/admin/login", "POST", { password: form.get("password") });
      window.dispatchEvent(new CustomEvent("rant-session-change", { detail: { user: { role: "admin" } } }));
      onLogin();
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Could not sign in.", "error");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card" style={{ maxWidth: 480 }}>
    <h2>Admin sign in</h2>
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="admin-password">Admin password</label><div className="password-field"><input id="admin-password" className="input" type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" required /><button type="button" className="password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide" : "Show"}</button></div></div>
      <button className="button button-primary" disabled={busy}>{busy ? "Checking…" : "Open dashboard"}</button>
    </form>
  </section>;
}

export function AdminPanel() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; description: string; confirmLabel: string; confirmVariant?: "primary" | "danger"; onConfirm: () => void } | null>(null);
  const [settings, setSettings] = useState<SettingsForm>({
    votingDeadline: "", revealAt: "", ceremonyMusicTracks: [], ceremonyMusicUrlDraft: "", ceremonyDrumRollUrl: "", ceremonyWinnerSoundUrl: "", allowVoteChanges: true,
    votingOpenOverride: "scheduled", revealOverride: "scheduled", groupAccessCode: "", hasGroupAccessCode: false,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [turnout, setTurnout] = useState<Turnout | null>(null);
  const [newCategory, setNewCategory] = useState({ title: "", description: "" });
  const [newPerson, setNewPerson] = useState({ name: "", photoUrl: "" });

  async function load() {
    setDashboardLoading(true);
    try {
      await request("/api/admin/session");
      setSignedIn(true);
      const [settingsData, categoryData, peopleData, turnoutData] = await Promise.all([
        request<{
          votingDeadline: string | null;
          revealAt: string | null;
          ceremonyMusicTracks: string[];
          ceremonyDrumRollUrl: string | null;
          ceremonyWinnerSoundUrl: string | null;
          allowVoteChanges: boolean;
          votingOpenOverride: boolean | null;
          revealOverride: boolean | null;
          hasGroupAccessCode: boolean;
        }>("/api/admin/settings"),
        request<{ categories: Category[] }>("/api/admin/categories"),
        request<{ people: Person[] }>("/api/admin/people"),
        request<Turnout>("/api/admin/turnout"),
      ]);
      setSettings({
        votingDeadline: toEATInput(settingsData.votingDeadline),
        revealAt: toEATInput(settingsData.revealAt),
        ceremonyMusicTracks: settingsData.ceremonyMusicTracks ?? [],
        ceremonyMusicUrlDraft: "",
        ceremonyDrumRollUrl: settingsData.ceremonyDrumRollUrl ?? "",
        ceremonyWinnerSoundUrl: settingsData.ceremonyWinnerSoundUrl ?? "",
        allowVoteChanges: settingsData.allowVoteChanges,
        votingOpenOverride: settingsData.votingOpenOverride === true ? "open" : settingsData.votingOpenOverride === false ? "closed" : "scheduled",
        revealOverride: settingsData.revealOverride === true ? "reveal" : settingsData.revealOverride === false ? "hidden" : "scheduled",
        groupAccessCode: "",
        hasGroupAccessCode: settingsData.hasGroupAccessCode,
      });
      setCategories(categoryData.categories);
      setPeople(peopleData.people);
      setTurnout(turnoutData);
      setSignedIn(true);
      setDashboardLoading(false);
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        setSignedIn(false);
      } else {
        setSignedIn((current) => current ?? false);
        setMessageKind("error");
        setMessage(error instanceof Error ? error.message : "Dashboard could not be loaded.");
      }
      setDashboardLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const handleSessionChange = (event: Event) => {
      const { user } = (event as CustomEvent<{ user: { role: "admin" | "voter" } | null }>).detail;
      if (!user || user.role !== "admin") setSignedIn(false);
    };
    window.addEventListener("rant-session-change", handleSessionChange);
    return () => window.removeEventListener("rant-session-change", handleSessionChange);
  }, []);
  useEffect(() => {
    if (message) notifyToast(message, messageKind);
  }, [message, messageKind]);

  async function action(run: () => Promise<unknown>, success: string) {
    setMessage("");
    try {
      await run();
      setMessageKind("success");
      setMessage(success);
      await load();
    } catch (error) {
      setMessageKind("error");
      setMessage(error instanceof Error ? error.message : "The action could not be completed.");
      await load();
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: Record<string, unknown> = {
      votingDeadline: fromEATInput(settings.votingDeadline),
      revealAt: fromEATInput(settings.revealAt),
      ceremonyMusicTracks: settings.ceremonyMusicTracks,
      ceremonyDrumRollUrl: settings.ceremonyDrumRollUrl.trim() || null,
      ceremonyWinnerSoundUrl: settings.ceremonyWinnerSoundUrl.trim() || null,
      allowVoteChanges: settings.allowVoteChanges,
      votingOpenOverride: settings.votingOpenOverride === "scheduled" ? null : settings.votingOpenOverride === "open",
      revealOverride: settings.revealOverride === "scheduled" ? null : settings.revealOverride === "reveal",
    };
    if (settings.groupAccessCode) payload.groupAccessCode = settings.groupAccessCode;
    await action(() => request("/api/admin/settings", "PATCH", payload), "Event settings saved.");
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await action(async () => {
      await request("/api/admin/categories", "POST", newCategory);
      setNewCategory({ title: "", description: "" });
    }, "Category created.");
  }

  async function createPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await action(async () => {
      await request("/api/admin/people", "POST", newPerson);
      setNewPerson({ name: "", photoUrl: "" });
    }, "Person added to every category.");
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const next = [...categories];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setCategories(next);
    await action(() => request("/api/admin/categories", "PATCH", { ids: next.map((category) => category.id) }), "Category order saved.");
  }

  if (signedIn === null || (signedIn && dashboardLoading)) return <LoadingSkeleton variant="dashboard" />;
  if (!signedIn) return <AdminLogin onLogin={() => {
    setMessageKind("success");
    setMessage("Admin signed in successfully.");
    void load();
  }} />;

  return (
    <div className="grid" style={{ marginTop: 22 }}>
      <section className="card admin-section">
        <div className="section-heading" style={{ marginTop: 0 }}><div><h2>Event settings</h2><p className="muted small">All scheduled times use Africa/Kampala (EAT, UTC+3).</p></div></div>
        <form onSubmit={saveSettings}>
          <div className="grid grid-two">
            <div className="field"><label htmlFor="deadline">Voting deadline · EAT</label><input id="deadline" className="input" type="datetime-local" value={settings.votingDeadline} onChange={(event) => setSettings({ ...settings, votingDeadline: event.target.value })} /></div>
            <div className="field"><label htmlFor="reveal">Results reveal · EAT</label><input id="reveal" className="input" type="datetime-local" value={settings.revealAt} onChange={(event) => setSettings({ ...settings, revealAt: event.target.value })} /></div>
          </div>
          <div className="grid grid-two">
            <div className="field"><label htmlFor="open-override">Voting override</label><select id="open-override" className="select" value={settings.votingOpenOverride} onChange={(event) => setSettings({ ...settings, votingOpenOverride: event.target.value as SettingsForm["votingOpenOverride"] })}><option value="scheduled">Follow deadline</option><option value="open">Open voting now</option><option value="closed">Close voting now</option></select></div>
            <div className="field"><label htmlFor="reveal-override">Results override</label><select id="reveal-override" className="select" value={settings.revealOverride} onChange={(event) => setSettings({ ...settings, revealOverride: event.target.value as SettingsForm["revealOverride"] })}><option value="scheduled">Follow reveal time</option><option value="reveal">Reveal results now</option><option value="hidden">Keep results hidden</option></select></div>
          </div>
          <label className="toolbar" style={{ margin: "14px 0" }}><input type="checkbox" checked={settings.allowVoteChanges} onChange={(event) => setSettings({ ...settings, allowVoteChanges: event.target.checked })} /> Allow voters to change their votes before voting closes</label>
          <div className="field"><label htmlFor="group-code">Group access code {settings.hasGroupAccessCode ? "(set; leave blank to keep current)" : "(required before registration)"}</label><input id="group-code" className="input" autoComplete="new-password" value={settings.groupAccessCode} onChange={(event) => setSettings({ ...settings, groupAccessCode: event.target.value })} /></div>
          <div className="ceremony-audio-settings">
            <h3>Private background music & reveal sounds</h3>
            <p className="muted small">Audio plays privately for signed-in voters and is never shown as a player or track list. Upload audio files or use direct HTTPS audio-file links; Spotify, YouTube, and SoundCloud pages cannot be played invisibly by a website.</p>
            <AudioUpload
              label="Add background tracks"
              onUpload={(url) => setSettings((current) => ({ ...current, ceremonyMusicTracks: [...current.ceremonyMusicTracks, url] }))}
            />
            <div className="grid" style={{ marginTop: 12 }}>
              {settings.ceremonyMusicTracks.map((track, index) => (
                <div className="toolbar" key={`${track}-${index}`}>
                  <span className="muted small">Track {index + 1}</span>
                  <div className="toolbar">
                    <button type="button" className="button button-secondary button-small" disabled={index === 0} aria-label={`Move track ${index + 1} up`} onClick={() => setSettings((current) => {
                      const tracks = [...current.ceremonyMusicTracks];
                      [tracks[index - 1], tracks[index]] = [tracks[index], tracks[index - 1]];
                      return { ...current, ceremonyMusicTracks: tracks };
                    })}>Move up</button>
                    <button type="button" className="button button-secondary button-small" disabled={index === settings.ceremonyMusicTracks.length - 1} aria-label={`Move track ${index + 1} down`} onClick={() => setSettings((current) => {
                      const tracks = [...current.ceremonyMusicTracks];
                      [tracks[index + 1], tracks[index]] = [tracks[index], tracks[index + 1]];
                      return { ...current, ceremonyMusicTracks: tracks };
                    })}>Move down</button>
                    <button type="button" className="button button-secondary button-small" onClick={() => setSettings((current) => ({ ...current, ceremonyMusicTracks: current.ceremonyMusicTracks.filter((_, trackIndex) => trackIndex !== index) }))}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="ceremony-music-url">Add a background track URL</label>
              <div className="inline-form">
                <input id="ceremony-music-url" className="input" type="url" inputMode="url" placeholder="https://example.com/song.mp3" value={settings.ceremonyMusicUrlDraft} onChange={(event) => setSettings({ ...settings, ceremonyMusicUrlDraft: event.target.value })} />
                <button type="button" className="button button-secondary" disabled={!settings.ceremonyMusicUrlDraft.trim()} onClick={() => setSettings((current) => ({ ...current, ceremonyMusicTracks: [...current.ceremonyMusicTracks, current.ceremonyMusicUrlDraft.trim()], ceremonyMusicUrlDraft: "" }))}>Add track</button>
              </div>
            </div>
            <div className="grid grid-two" style={{ marginTop: 14 }}>
              <div>
                <AudioUpload multiple={false} label="Upload drum roll / suspense sound" onUpload={(url) => setSettings((current) => ({ ...current, ceremonyDrumRollUrl: url }))} />
                <div className="field"><label htmlFor="ceremony-drum-roll">Or direct audio URL</label><input id="ceremony-drum-roll" className="input" type="url" inputMode="url" placeholder="https://example.com/drum-roll.mp3" value={settings.ceremonyDrumRollUrl} onChange={(event) => setSettings({ ...settings, ceremonyDrumRollUrl: event.target.value })} /></div>
              </div>
              <div>
                <AudioUpload multiple={false} label="Upload winner reveal sound" onUpload={(url) => setSettings((current) => ({ ...current, ceremonyWinnerSoundUrl: url }))} />
                <div className="field"><label htmlFor="ceremony-winner-sound">Or direct audio URL</label><input id="ceremony-winner-sound" className="input" type="url" inputMode="url" placeholder="https://example.com/winner.mp3" value={settings.ceremonyWinnerSoundUrl} onChange={(event) => setSettings({ ...settings, ceremonyWinnerSoundUrl: event.target.value })} /></div>
              </div>
            </div>
          </div>
          <button className="button button-primary">Save event settings</button>
        </form>
      </section>

      <section className="card admin-section">
        <h2>Categories</h2>
        <p className="muted small">People on the shared list below are automatically available in every category. Categories and people with saved votes cannot be deleted.</p>
        <form className="inline-form" onSubmit={(event) => void createCategory(event)}>
          <div className="field"><label htmlFor="new-category">New category</label><input id="new-category" className="input" placeholder="Rant of the Year" value={newCategory.title} onChange={(event) => setNewCategory({ ...newCategory, title: event.target.value })} required /></div>
          <div className="field"><label htmlFor="new-category-desc">Short description</label><input id="new-category-desc" className="input" placeholder="Optional" value={newCategory.description} onChange={(event) => setNewCategory({ ...newCategory, description: event.target.value })} /></div>
          <button className="button button-primary">Add category</button>
        </form>
        <div className="grid" style={{ marginTop: 18 }}>
          {categories.map((category, index) => (
            <CategoryAdmin
              key={category.id}
              category={category}
              index={index}
              total={categories.length}
              onMove={moveCategory}
              onUpdate={(patch) => void action(() => request(`/api/admin/categories/${category.id}`, "PATCH", patch), "Category updated.")}
              onDelete={() => setConfirmDialog({
                title: "Delete category?",
                description: `Delete “${category.title}”? This is only possible if it has no votes.`,
                confirmLabel: "Delete category",
                confirmVariant: "danger",
                onConfirm: () => { void action(() => request(`/api/admin/categories/${category.id}`, "DELETE"), "Category deleted."); },
              })}
            />
          ))}
          {!categories.length && <p className="muted">Add the first category above.</p>}
        </div>
      </section>

      <section className="card admin-section">
        <h2>People · shared nominees</h2>
        <p className="muted small">Add each person once. Voters can choose any person in every category. A person with saved votes cannot be removed.</p>
        <form className="inline-form" onSubmit={(event) => void createPerson(event)}>
          <div className="field">
            <label htmlFor="new-person-name">Person name</label>
            <input id="new-person-name" className="input" value={newPerson.name} onChange={(event) => setNewPerson({ ...newPerson, name: event.target.value })} maxLength={60} required />
          </div>
          <PhotoPicker label="Person photo" value={newPerson.photoUrl} onChange={(photoUrl) => setNewPerson({ ...newPerson, photoUrl })} />
          <button className="button button-primary">Add person</button>
        </form>
        <div className="grid" style={{ marginTop: 16 }}>
          {people.map((person) => (
            <PersonAdmin
              key={person.id}
              person={person}
              onSave={(values) => void action(() => request(`/api/admin/people/${person.id}`, "PATCH", values), "Person updated across categories.")}
              onDelete={() => setConfirmDialog({
                title: "Remove person?",
                description: `Remove ${person.name} from all categories?`,
                confirmLabel: "Remove person",
                confirmVariant: "danger",
                onConfirm: () => { void action(() => request(`/api/admin/people/${person.id}`, "DELETE"), "Person removed."); },
              })}
            />
          ))}
          {!people.length && <p className="muted">Add people above. Everyone added will be available in every category.</p>}
        </div>
      </section>

      <section className="card admin-section">
        <div className="section-heading" style={{ marginTop: 0 }}>
          <div><h2>Turnout</h2><p className="muted small">Counts only. No vote choices or nominee-level totals are shown here.</p></div>
          <button className="button button-secondary button-small" onClick={() => void load()}>Refresh</button>
        </div>
        {turnout && <>
          <div className="stat">{turnout.registered} <span className="muted small">registered voters</span></div>
          <div className="grid grid-two" style={{ marginTop: 14 }}>{turnout.categories.map((category) => <div key={category.id} className="notice"><strong>{category.title}</strong><div className="muted small">{category.voted} voters submitted</div></div>)}</div>
          <h3 style={{ marginTop: 24 }}>Still to finish ({turnout.unfinished.length})</h3>
          <p className="muted small">Names only, for a friendly nudge in the group chat.</p>
          <div className="toolbar">{turnout.unfinished.length ? turnout.unfinished.map((name) => <span className="notice" key={name}>{name}</span>) : <span className="muted">Everyone has finished voting.</span>}</div>
        </>}
      </section>
      {confirmDialog && <ConfirmDialog
        title={confirmDialog.title}
        confirmLabel={confirmDialog.confirmLabel}
        confirmVariant={confirmDialog.confirmVariant}
        onConfirm={() => {
          confirmDialog.onConfirm();
          setConfirmDialog(null);
        }}
        onCancel={() => setConfirmDialog(null)}
      >{confirmDialog.description}</ConfirmDialog>}
    </div>
  );
}

function CategoryAdmin({
  category, index, total, onMove, onUpdate, onDelete,
}: {
  category: Category;
  index: number;
  total: number;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  onUpdate: (patch: { title: string; description: string; musicUrl: string | null }) => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(category.title);
  const [description, setDescription] = useState(category.description);
  const [musicUrl, setMusicUrl] = useState(category.music_url ?? "");
  const [orderBusy, setOrderBusy] = useState(false);
  async function move(direction: -1 | 1) {
    setOrderBusy(true);
    try { await onMove(index, direction); } finally { setOrderBusy(false); }
  }
  return (
    <article className="notice">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <strong>Category {index + 1}</strong>
        <div className="toolbar">
          <button className="button button-secondary button-small" disabled={index === 0 || orderBusy} onClick={() => void move(-1)} aria-label="Move category up">↑</button>
          <button className="button button-secondary button-small" disabled={index === total - 1 || orderBusy} onClick={() => void move(1)} aria-label="Move category down">↓</button>
          <button className="button button-danger button-small" onClick={onDelete}>Delete</button>
        </div>
      </div>
      <div className="inline-form">
        <div className="field"><label>Title</label><input className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} /></div>
        <div className="field"><label>Description</label><input className="input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={180} /></div>
      </div>
      <AudioUpload multiple={false} label={`Upload song for ${category.title}`} onUpload={setMusicUrl} />
      <div className="field">
        <label htmlFor={`category-song-${category.id}`}>Category song URL</label>
        <input id={`category-song-${category.id}`} className="input" type="url" inputMode="url" placeholder="https://example.com/song.mp3" value={musicUrl} onChange={(event) => setMusicUrl(event.target.value)} />
        <span className="muted small">This track fades in when a voter opens this category.</span>
      </div>
      <button className="button button-secondary button-small" onClick={() => onUpdate({ title, description, musicUrl: musicUrl.trim() || null })}>Save category</button>
    </article>
  );
}

function PersonAdmin({
  person,
  onSave,
  onDelete,
}: {
  person: Person;
  onSave: (values: { name: string; photoUrl: string }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(person.name);
  const [photoUrl, setPhotoUrl] = useState(person.photo_url ?? "");
  return (
    <article className="notice">
      <div className="inline-form">
        <div className="field">
          <label htmlFor={`person-name-${person.id}`}>Name</label>
          <input id={`person-name-${person.id}`} className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
        </div>
      </div>
      <PhotoPicker label={`Photo for ${person.name}`} value={photoUrl} onChange={setPhotoUrl} />
      <div className="toolbar">
        <button className="button button-secondary button-small" onClick={() => onSave({ name, photoUrl })}>Save person</button>
        <button className="button button-danger button-small" onClick={onDelete}>Remove from all categories</button>
      </div>
    </article>
  );
}
