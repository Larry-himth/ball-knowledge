"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingSkeleton } from "@/components/loading-skeleton";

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
  const [viewer, setViewer] = useState<boolean | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");

  async function load() {
    try {
      const response = await fetch("/api/categories");
      const result = await response.json();
      const sessionResponse = await fetch("/api/session", { cache: "no-store" });
      if (!sessionResponse.ok) throw new Error("Your sign-in status could not be checked.");
      const session = await sessionResponse.json();
      const signedInAsVoter = session.user?.role === "voter";
      setViewer(signedInAsVoter);
      if (response.ok) {
        setData(result);
        const savedVotes: Record<string, string> = {};
        for (const vote of result.myVotes as BallotData["myVotes"]) {
          savedVotes[vote.categoryId] = vote.nomineeId;
        }
        setDrafts(savedVotes);
        const authFeedback = window.sessionStorage.getItem("rant-auth-feedback");
        if (authFeedback && signedInAsVoter) {
          window.sessionStorage.removeItem("rant-auth-feedback");
          setMessageKind("success");
          setMessage(authFeedback);
        }
      } else {
        setMessageKind("error");
        setMessage(result.error ?? "The ballot could not be loaded.");
      }
    } catch {
      setMessageKind("error");
      setMessage("The ballot could not be loaded. Please try again.");
    }
  }

  useEffect(() => {
    void load();
    return () => {
      window.dispatchEvent(new CustomEvent("rant-category-audio", { detail: null }));
    };
  }, []);

  const submitted = useMemo(() => new Set(data?.myVotes.map((vote) => vote.categoryId) ?? []), [data]);
  const selectedCategory = data?.categories.find((category) => category.id === selectedCategoryId);
  const selectedCategoryIndex = data?.categories.findIndex((category) => category.id === selectedCategoryId) ?? -1;

  function openCategory(categoryId: string) {
    setSelectedCategoryId(categoryId);
    setConfirming(null);
    window.dispatchEvent(new CustomEvent("rant-category-audio", { detail: categoryId }));
  }

  function closeCategory() {
    setSelectedCategoryId(null);
    setConfirming(null);
    window.dispatchEvent(new CustomEvent("rant-category-audio", { detail: null }));
  }

  function openNextCategory() {
    const nextCategory = data?.categories[selectedCategoryIndex + 1];
    if (nextCategory) openCategory(nextCategory.id);
    else closeCategory();
  }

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
      if (!response.ok) {
        setMessageKind("error");
        setMessage(result.error ?? "Your vote could not be saved.");
      }
      else {
        setConfirming(null);
        setMessageKind("success");
        setMessage(`Your pick for “${category.title}” is locked in.`);
        await load();
      }
    } catch {
      setMessageKind("error");
      setMessage("The server could not be reached. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!data || viewer === null) return message
    ? <p className="notice notice-error" role="alert">{message}</p>
    : <LoadingSkeleton />;

  if (!selectedCategory) {
    return (
      <>
        {message && <p className={`notice ${messageKind === "error" ? "notice-error" : "notice-success"}`} role={messageKind === "error" ? "alert" : "status"}>{message}</p>}
        <div className="grid">
          {data.categories.map((category, index) => (
            <button key={category.id} type="button" className="card category-card category-choice" onClick={() => openCategory(category.id)}>
              <span className="eyebrow">Category {index + 1}</span>
              <strong className="category-choice-title">{category.title}</strong>
              {category.description && <span className="muted small">{category.description}</span>}
              <span className="muted small">{submitted.has(category.id) ? "Your vote is saved" : "Choose nominees →"}</span>
            </button>
          ))}
          {!data.categories.length && <p className="muted">Categories haven’t been added yet.</p>}
        </div>
      </>
    );
  }

  const currentVoteId = data.myVotes.find((vote) => vote.categoryId === selectedCategory.id)?.nomineeId;
  const draftId = drafts[selectedCategory.id] ?? "";
  const hasChanged = Boolean(currentVoteId && draftId !== currentVoteId);
  const canChange = !currentVoteId || data.allowVoteChanges;
  const selected = selectedCategory.nominees.find((nominee) => nominee.id === draftId);

  return (
    <>
      <button className="button button-secondary button-small" type="button" onClick={closeCategory}>← All categories</button>
      <section className="card" style={{ margin: "16px 0" }}>
        <div className="eyebrow">{submitted.size} of {data.categories.length} categories voted</div>
        <h2 style={{ margin: "8px 0" }}>{selectedCategory.title}</h2>
        {selectedCategory.description && <p className="muted">{selectedCategory.description}</p>}
        <p className="muted small">Choose one person. The person with the most votes in this category wins.</p>
        {!viewer && <p className="small"><Link href="/login" style={{ color: "var(--gold)" }}>Register or sign in</Link> before submitting a vote.</p>}
        {!data.votingOpen && <p className="muted small">Ballot submissions are closed. Results remain hidden until the scheduled reveal.</p>}
        {viewer && !data.allowVoteChanges && <p className="muted small">Saved votes are locked and cannot be changed.</p>}
      </section>
      {message && <p className={`notice ${messageKind === "error" ? "notice-error" : "notice-success"}`} role={messageKind === "error" ? "alert" : "status"}>{message}</p>}
      <section className="card category-card">
        <div className="nominee-grid">
          {selectedCategory.nominees.map((nominee) => (
            <button
              key={nominee.id}
              className="nominee-option"
              type="button"
              aria-pressed={draftId === nominee.id}
              disabled={!canChange || !data.votingOpen}
              onClick={() => {
                setDrafts((value) => ({ ...value, [selectedCategory.id]: nominee.id }));
                setConfirming(selectedCategory.id);
              }}
            >
              <NomineePhoto nominee={nominee} />
              <span><strong>{nominee.name}</strong>{nominee.citation && <span className="muted small" style={{ display: "block" }}>{nominee.citation}</span>}</span>
              {currentVoteId === nominee.id && <span className="muted small" style={{ marginLeft: "auto" }}>Your pick</span>}
            </button>
          ))}
          {!selectedCategory.nominees.length && <p className="muted small">No nominees have been added yet.</p>}
        </div>
        {confirming === selectedCategory.id && data.votingOpen && canChange && selected && (
          <ConfirmDialog
            title="Confirm your vote"
            confirmLabel={busy === selectedCategory.id ? "Saving…" : "Confirm vote"}
            confirmDisabled={busy === selectedCategory.id || !viewer}
            onConfirm={() => void save(selectedCategory)}
            onCancel={() => setConfirming(null)}
          >
            Your pick for {selectedCategory.title} is <strong>{selected.name}</strong>. You can only change it if voting changes are allowed.
          </ConfirmDialog>
        )}
        {submitted.has(selectedCategory.id) && !hasChanged && <p className="small" style={{ color: "var(--gold)" }}>✓ Vote saved</p>}
        {submitted.has(selectedCategory.id) && !hasChanged && (
          <div className="row-actions">
            {selectedCategoryIndex < data.categories.length - 1
              ? <button className="button button-primary button-small" type="button" onClick={openNextCategory}>
                  Next category: {data.categories[selectedCategoryIndex + 1].title} →
                </button>
              : <button className="button button-primary button-small" type="button" onClick={closeCategory}>Finish ballot · All categories</button>}
          </div>
        )}
      </section>
    </>
  );
}
