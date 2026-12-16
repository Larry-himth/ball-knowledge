"use client";

import { useEffect, useState, type FormEvent } from "react";

type Nominee = { id: string; name: string; photo_url: string | null; citation: string };
type Category = { id: string; title: string; description: string; sort_order: number; nominees: Nominee[] };
type SettingsForm = {
  votingDeadline: string;
  revealAt: string;
  allowVoteChanges: boolean;
  votingOpenOverride: "scheduled" | "open" | "closed";
  revealOverride: "scheduled" | "reveal" | "hidden";
  groupAccessCode: string;
  hasGroupAccessCode: boolean;
};
type Turnout = { registered: number; categories: { id: string; title: string; voted: number }[]; unfinished: string[] };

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
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await request("/api/admin/login", "POST", { password: form.get("password") });
      window.dispatchEvent(new CustomEvent("rant-session-change", { detail: { user: { role: "admin" } } }));
      onLogin();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card" style={{ maxWidth: 480 }}>
    <h2>Admin sign in</h2>
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="admin-password">Admin password</label><input id="admin-password" className="input" type="password" name="password" autoComplete="current-password" required /></div>
      {message && <p className="notice notice-error" role="alert">{message}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? "Checking…" : "Open dashboard"}</button>
    </form>
  </section>;
}

export function AdminPanel() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState<SettingsForm>({
    votingDeadline: "", revealAt: "", allowVoteChanges: true,
    votingOpenOverride: "scheduled", revealOverride: "scheduled", groupAccessCode: "", hasGroupAccessCode: false,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [turnout, setTurnout] = useState<Turnout | null>(null);
  const [newCategory, setNewCategory] = useState({ title: "", description: "" });
  const [newNominees, setNewNominees] = useState<Record<string, { name: string; photoUrl: string; citation: string }>>({});
  const [editing, setEditing] = useState<Record<string, { name: string; photoUrl: string; citation: string }>>({});

  async function load() {
    try {
      await request("/api/admin/session");
      setSignedIn(true);
      const [settingsData, categoryData, turnoutData] = await Promise.all([
        request<{
          votingDeadline: string | null;
          revealAt: string | null;
          allowVoteChanges: boolean;
          votingOpenOverride: boolean | null;
          revealOverride: boolean | null;
          hasGroupAccessCode: boolean;
        }>("/api/admin/settings"),
        request<{ categories: Category[] }>("/api/admin/categories"),
        request<Turnout>("/api/admin/turnout"),
      ]);
      setSettings({
        votingDeadline: toEATInput(settingsData.votingDeadline),
        revealAt: toEATInput(settingsData.revealAt),
        allowVoteChanges: settingsData.allowVoteChanges,
        votingOpenOverride: settingsData.votingOpenOverride === true ? "open" : settingsData.votingOpenOverride === false ? "closed" : "scheduled",
        revealOverride: settingsData.revealOverride === true ? "reveal" : settingsData.revealOverride === false ? "hidden" : "scheduled",
        groupAccessCode: "",
        hasGroupAccessCode: settingsData.hasGroupAccessCode,
      });
      setCategories(categoryData.categories);
      setTurnout(turnoutData);
      setSignedIn(true);
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        setSignedIn(false);
      } else {
        setSignedIn((current) => current ?? false);
        setMessage(error instanceof Error ? error.message : "Dashboard could not be loaded.");
      }
    }
  }

  useEffect(() => { void load(); }, []);

  async function action(run: () => Promise<unknown>, success: string) {
    setMessage("");
    try {
      await run();
      setMessage(success);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The action could not be completed.");
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: Record<string, unknown> = {
      votingDeadline: fromEATInput(settings.votingDeadline),
      revealAt: fromEATInput(settings.revealAt),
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

  async function createNominee(event: FormEvent<HTMLFormElement>, categoryId: string) {
    event.preventDefault();
    const values = newNominees[categoryId] ?? { name: "", photoUrl: "", citation: "" };
    await action(async () => {
      await request("/api/admin/nominees", "POST", { ...values, categoryId });
      setNewNominees((current) => ({ ...current, [categoryId]: { name: "", photoUrl: "", citation: "" } }));
    }, "Nominee added.");
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const next = [...categories];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setCategories(next);
    await action(() => request("/api/admin/categories", "PATCH", { ids: next.map((category) => category.id) }), "Category order saved.");
  }

  if (signedIn === null) return <p className="notice">Loading dashboard…</p>;
  if (!signedIn) return <><AdminLogin onLogin={() => void load()} />{message && <p className="notice notice-error" role="alert">{message}</p>}</>;

  return (
    <div className="grid" style={{ marginTop: 22 }}>
      {message && <p className="notice" role="status">{message}</p>}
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
          <button className="button button-primary">Save event settings</button>
        </form>
      </section>

      <section className="card admin-section">
        <h2>Categories & nominees</h2>
        <p className="muted small">Deleting a category or nominee that already has votes is blocked. Photo URLs should point to optimized, publicly accessible images.</p>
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
              onDelete={() => {
                if (window.confirm(`Delete “${category.title}”? This is only possible if it has no votes.`)) {
                  void action(() => request(`/api/admin/categories/${category.id}`, "DELETE"), "Category deleted.");
                }
              }}
              draft={newNominees[category.id] ?? { name: "", photoUrl: "", citation: "" }}
              setDraft={(draft) => setNewNominees((current) => ({ ...current, [category.id]: draft }))}
              onCreateNominee={(event) => void createNominee(event, category.id)}
              editing={editing}
              setEditing={setEditing}
              onAction={action}
            />
          ))}
          {!categories.length && <p className="muted">Add the first category above.</p>}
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
      <button className="button button-secondary" onClick={() => void (async () => {
        await action(async () => {
          await request("/api/admin/logout", "POST");
          const response = await fetch("/api/session");
          const session = await response.json();
          window.dispatchEvent(new CustomEvent("rant-session-change", { detail: { user: session.user } }));
        }, "Signed out.");
      })()}>Sign out</button>
    </div>
  );
}

function CategoryAdmin({
  category, index, total, onMove, onUpdate, onDelete, draft, setDraft, onCreateNominee, editing, setEditing, onAction,
}: {
  category: Category;
  index: number;
  total: number;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  onUpdate: (patch: { title: string; description: string }) => void;
  onDelete: () => void;
  draft: { name: string; photoUrl: string; citation: string };
  setDraft: (draft: { name: string; photoUrl: string; citation: string }) => void;
  onCreateNominee: (event: FormEvent<HTMLFormElement>) => void;
  editing: Record<string, { name: string; photoUrl: string; citation: string }>;
  setEditing: React.Dispatch<React.SetStateAction<Record<string, { name: string; photoUrl: string; citation: string }>>>;
  onAction: (run: () => Promise<unknown>, success: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(category.title);
  const [description, setDescription] = useState(category.description);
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
        <button className="button button-secondary button-small" onClick={() => onUpdate({ title, description })}>Save</button>
      </div>
      <h3 style={{ margin: "20px 0 8px" }}>Nominees ({category.nominees.length})</h3>
      {category.nominees.map((nominee) => {
        const values = editing[nominee.id] ?? { name: nominee.name, photoUrl: nominee.photo_url ?? "", citation: nominee.citation };
        return <div key={nominee.id} className="notice" style={{ background: "var(--surface)" }}>
          <div className="inline-form">
            <div className="field"><label>Name</label><input className="input" value={values.name} onChange={(event) => setEditing((current) => ({ ...current, [nominee.id]: { ...values, name: event.target.value } }))} /></div>
            <div className="field"><label>Photo URL</label><input className="input" type="url" value={values.photoUrl} onChange={(event) => setEditing((current) => ({ ...current, [nominee.id]: { ...values, photoUrl: event.target.value } }))} /></div>
            <div className="field"><label>Citation</label><input className="input" value={values.citation} onChange={(event) => setEditing((current) => ({ ...current, [nominee.id]: { ...values, citation: event.target.value } }))} /></div>
          </div>
          <div className="toolbar">
            <button className="button button-secondary button-small" onClick={() => void onAction(() => request(`/api/admin/nominees/${nominee.id}`, "PATCH", values), "Nominee updated.")}>Save nominee</button>
            <button className="button button-danger button-small" onClick={() => {
              if (window.confirm(`Remove ${nominee.name}? This is only possible if they have no votes.`)) {
                void onAction(() => request(`/api/admin/nominees/${nominee.id}`, "DELETE"), "Nominee removed.");
              }
            }}>Remove</button>
          </div>
        </div>;
      })}
      <form className="inline-form" onSubmit={onCreateNominee}>
        <div className="field"><label>Add nominee</label><input className="input" placeholder="Name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></div>
        <div className="field"><label>Photo URL (optional)</label><input className="input" type="url" placeholder="https://" value={draft.photoUrl} onChange={(event) => setDraft({ ...draft, photoUrl: event.target.value })} /></div>
        <div className="field"><label>One-line citation</label><input className="input" placeholder="Why they’re nominated" value={draft.citation} onChange={(event) => setDraft({ ...draft, citation: event.target.value })} /></div>
        <button className="button button-primary button-small">Add nominee</button>
      </form>
    </article>
  );
}
