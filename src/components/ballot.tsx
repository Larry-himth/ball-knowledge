"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Nominee = { id: string; name: string; photo_url: string | null; citation: string };
type Category = { id: string; title: string; description: string; nominees: Nominee[] };
type BallotData = {
  categories: Category[];
  myVotes: { categoryId: string; nomineeId: string }[];
  votingOpen: boolean;
  allowVoteChanges: boolean;
  deadline: string | null;
};

function NomineePhoto({ nominee }: { nominee: Nominee }) {
  return nominee.photo_url
    ? <img className="nominee-photo" src={nominee.photo_url} alt="" loading="lazy" decoding="async" />
    : <span className="nominee-photo nominee-placeholder" aria-hidden="true">{nominee.name.slice(0, 1).toUpperCase()}</span>;
}

export function Ballot() {
  const [data, setData] = useState<BallotData | null>(null);
  const [viewer, setViewer] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/categories");
    const result = await response.json();
    if (response.ok) {
      setData(result);
      setDrafts(Object.fromEntries(result.myVotes.map((vote: BallotData["myVotes"][number]) => [vote.categoryId, vote.nomineeId])));
    } else setMessage(result.error ?? "The ballot could not be loaded.");
    const session = await fetch("/api/session").then((res) => res.json());
    setViewer(session.user?.role === "voter");
  }

  useEffect(() => { void load(); }, []);

  const submitted = useMemo(() => new Set(data?.myVotes.map((vote) => vote.categoryId) ?? []), [data]);
  const pickedCount = data ? data.categories.filter((category) => Boolean(drafts[category.id])).length : 0;

  async function save(category: Category) {
    if (!viewer) return;
    const nomineeId = drafts[category.id];
    if (!nomineeId) return;
    setBusy(category.id);
    setMessage("");
    try {
      const response = await fetch("/api/votes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ categoryId: category.id, nomineeId }),
      });
      const result = await response.json();
      if (!response.ok) setMessage(result.error ?? "Your vote could not be saved.");
      else {
        setConfirming(null);
        setMessage(`Your pick for “${category.title}” is locked in.`);
        await load();
      }
    } catch {
      setMessage("The server could not be reached. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!data) return <p className="notice" role="status">{message || "Loading the ballot…"}</p>;

  return (
    <>
      <section className="card" style={{ margin: "22px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
          <strong>{viewer ? `You've voted in ${submitted.size} of ${data.categories.length} categories` : "Sign in to save your ballot"}</strong>
          <span className="muted small">{data.votingOpen ? "Voting open" : "Voting closed"}</span>
        </div>
        <div className="progress-track" role="progressbar" aria-label="Ballot progress" aria-valuenow={submitted.size} aria-valuemin={0} aria-valuemax={data.categories.length}>
          <div className="progress-fill" style={{ width: `${data.categories.length ? submitted.size / data.categories.length * 100 : 0}%` }} />
        </div>
        {!viewer && <p className="small"><Link href="/login" style={{ color: "var(--gold)" }}>Register or sign in</Link> before submitting a vote.</p>}
        {!data.votingOpen && <p className="muted small">Ballot submissions are closed. Results remain hidden until the scheduled reveal.</p>}
        {viewer && !data.allowVoteChanges && <p className="muted small">Saved votes are locked and cannot be changed.</p>}
      </section>
      {message && <p className="notice" role="status">{message}</p>}
      <div className="grid">
        {data.categories.map((category, index) => {
          const currentVote = data.myVotes.find((vote) => vote.categoryId === category.id)?.nomineeId;
          const hasChanged = currentVote && drafts[category.id] !== currentVote;
          const canChange = !currentVote || data.allowVoteChanges;
          const selected = category.nominees.find((nominee) => nominee.id === drafts[category.id]);
          return (
            <section key={category.id} className="card category-card">
              <div className="eyebrow">Category {index + 1}</div>
              <h3>{category.title}</h3>
              {category.description && <p className="muted small">{category.description}</p>}
              <div className="nominee-grid">
                {category.nominees.map((nominee) => (
                  <button
                    key={nominee.id}
                    className="nominee-option"
                    type="button"
                    aria-pressed={drafts[category.id] === nominee.id}
                    disabled={!canChange || !data.votingOpen}
                    onClick={() => { setDrafts((value) => ({ ...value, [category.id]: nominee.id })); setConfirming(category.id); }}
                  >
                    <NomineePhoto nominee={nominee} />
                    <span><strong>{nominee.name}</strong>{nominee.citation && <span className="muted small" style={{ display: "block" }}>{nominee.citation}</span>}</span>
                    {currentVote === nominee.id && <span className="muted small" style={{ marginLeft: "auto" }}>Your pick</span>}
                  </button>
                ))}
                {!category.nominees.length && <p className="muted small">No nominees have been added yet.</p>}
              </div>
              {confirming === category.id && selected && data.votingOpen && canChange && (
                <div className="notice">
                  <strong>Confirm your pick:</strong> {selected.name}
                  <div className="row-actions" style={{ marginTop: 12 }}>
                    <button className="button button-primary button-small" disabled={busy === category.id || !viewer} onClick={() => void save(category)}>
                      {busy === category.id ? "Saving…" : "Confirm vote"}
                    </button>
                    <button className="button button-secondary button-small" onClick={() => setConfirming(null)}>Not yet</button>
                  </div>
                </div>
              )}
              {submitted.has(category.id) && !hasChanged && <p className="small" style={{ color: "var(--gold)" }}>✓ Vote saved</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
