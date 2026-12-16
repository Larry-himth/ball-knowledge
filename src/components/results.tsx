"use client";

import { toBlob } from "html-to-image";
import { useEffect, useRef, useState } from "react";

type ResultNominee = {
  id: string;
  name: string;
  photo_url: string | null;
  citation: string;
  votes: number;
  percentage: number;
  place: number;
  tied: boolean;
  winner: boolean;
};
type ResultCategory = {
  id: string;
  title: string;
  description: string;
  totalVotes: number;
  tied: boolean;
  nominees: ResultNominee[];
  winners: ResultNominee[];
};
type ResultsData = {
  categories: ResultCategory[];
  stats: {
    registeredVoters: number;
    participatingVoters: number;
    mostDominantWinner: { categoryTitle: string; nomineeName: string; percentage: number; tied: boolean } | null;
    closestRace: { title: string; margin: number; totalVotes: number } | null;
  };
};

function Photo({ src, name }: { src: string | null; name: string }) {
  return src ? <img className="nominee-photo" src={src} alt="" loading="lazy" decoding="async" /> : <span className="nominee-photo nominee-placeholder" aria-hidden="true">{name.slice(0, 1)}</span>;
}

function ordinal(place: number): string {
  const suffix = place % 100 >= 11 && place % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[place % 10] ?? "th";
  return `${place}${suffix}`;
}

function playCeremonyCue(context: AudioContext, cue: "nominee" | "winner" | "category") {
  const notes = cue === "winner" ? [523.25, 659.25, 783.99] : cue === "category" ? [392, 523.25] : [440, 523.25];
  const start = context.currentTime;
  for (const [index, frequency] of notes.entries()) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const onset = start + index * (cue === "winner" ? 0.16 : 0.11);
    oscillator.type = cue === "winner" ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(frequency, onset);
    gain.gain.setValueAtTime(0.0001, onset);
    gain.gain.exponentialRampToValueAtTime(cue === "winner" ? 0.12 : 0.065, onset + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, onset + (cue === "winner" ? 0.65 : 0.28));
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(onset);
    oscillator.stop(onset + (cue === "winner" ? 0.68 : 0.31));
  }
}

function WinnerShare({ category, nominee }: { category: ResultCategory; nominee: ResultNominee }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");

  async function share() {
    if (!cardRef.current) return;
    setMessage("");
    try {
      const blob = await toBlob(cardRef.current, { pixelRatio: 2, cacheBust: true });
      if (!blob) throw new Error("Image could not be generated.");
      const file = new File([blob], "rant-awards-winner.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `${category.title} winner`, text: `${nominee.name} — ${category.title}`, files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "rant-awards-winner.png";
        anchor.click();
        URL.revokeObjectURL(url);
        setMessage("Winner card downloaded. Share it to the group chat.");
      }
    } catch {
      setMessage("Could not create the share image. Check the nominee photo URL or try downloading again.");
    }
  }

  return (
    <>
      <div className="winner-share" ref={cardRef}>
        <div className="eyebrow">0% Ball Knowledge, 100% Rant Awards</div>
        <h2>{category.title}</h2>
        {nominee.photo_url && <img src={nominee.photo_url} alt="" style={{ width: 120, height: 120, objectFit: "cover", borderRadius: "50%" }} />}
        <h1 style={{ margin: "12px 0", fontSize: 34 }}>{nominee.name}</h1>
        <p>{category.tied ? "CO-WINNER" : "THE WINNER"} · {nominee.percentage}% of votes</p>
      </div>
      <button className="button button-secondary button-small" onClick={() => void share()}>Share winner card</button>
      {message && <p className="muted small" role="status">{message}</p>}
    </>
  );
}

function ResultCard({ category, index }: { category: ResultCategory; index: number }) {
  return (
    <article className="card recap-category-card" style={{ animationDelay: `${index * 80}ms` }}>
      <div className="section-heading" style={{ marginTop: 0 }}>
        <div><h2>{category.title}</h2>{category.description && <p className="muted small">{category.description}</p>}</div>
        <span className="muted small">{category.totalVotes} votes</span>
      </div>
      {category.tied && <p className="notice">It’s a tie — co-winners share the award.</p>}
      {category.nominees.map((nominee) => (
        <div key={nominee.id} className={`results-nominee ${nominee.winner ? "gold-card" : ""}`}>
          <span className="rank">{nominee.winner ? "🏆" : `${nominee.tied ? "T-" : ""}${ordinal(nominee.place)}`}</span>
          <Photo src={nominee.photo_url} name={nominee.name} />
          <div><strong>{nominee.name}</strong>{nominee.winner && <div className="winner-label">{category.tied ? "CO-WINNER" : "WINNER"}</div>}{nominee.citation && <div className="muted small">{nominee.citation}</div>}</div>
          <div className="results-score">{nominee.votes}<div className="muted small">{nominee.percentage}%</div></div>
        </div>
      ))}
      {!category.nominees.length && <p className="muted">No nominees were added for this category.</p>}
      {category.winners.map((winner) => <WinnerShare key={winner.id} category={category} nominee={winner} />)}
      {!category.winners.length && category.nominees.length > 0 && <p className="muted small">No votes were cast in this category.</p>}
    </article>
  );
}

function Ceremony({ categories }: { categories: ResultCategory[] }) {
  const [index, setIndex] = useState(0);
  const [nomineeIndex, setNomineeIndex] = useState(-1);
  const [winnerRevealed, setWinnerRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundMessage, setSoundMessage] = useState("");
  const audioContext = useRef<AudioContext | null>(null);
  const category = categories[index];
  const last = index === categories.length - 1;
  const nominee = category?.nominees[nomineeIndex];
  const allNomineesRevealed = nomineeIndex >= (category?.nominees.length ?? 0) - 1;

  useEffect(() => () => {
    void audioContext.current?.close();
  }, []);

  useEffect(() => {
    if (!isPlaying || finished || !category) return;
    const delay = winnerRevealed ? 7200 : nomineeIndex < 0 ? 2400 : allNomineesRevealed ? 5200 : 4300;
    const timer = window.setTimeout(() => {
      if (winnerRevealed) {
        if (last) setFinished(true);
        else {
          setIndex((current) => current + 1);
          setNomineeIndex(-1);
          setWinnerRevealed(false);
        }
      } else if (nomineeIndex < category.nominees.length - 1) {
        setNomineeIndex((current) => current + 1);
      } else {
        setWinnerRevealed(true);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [allNomineesRevealed, category, finished, index, isPlaying, last, nomineeIndex, winnerRevealed]);

  useEffect(() => {
    if (!soundEnabled || !audioContext.current || audioContext.current.state !== "running" || finished) return;
    playCeremonyCue(audioContext.current, winnerRevealed ? "winner" : nomineeIndex < 0 ? "category" : "nominee");
  }, [finished, index, nomineeIndex, soundEnabled, winnerRevealed]);

  async function toggleSound() {
    setSoundMessage("");
    if (soundEnabled) {
      setSoundEnabled(false);
      return;
    }
    try {
      const context = audioContext.current ?? new window.AudioContext();
      audioContext.current = context;
      await context.resume();
      setSoundEnabled(true);
    } catch {
      setSoundMessage("Sound is unavailable in this browser.");
    }
  }

  if (finished || !category) {
    return <section className="card ceremony-finale"><div className="eyebrow">The final whistle</div><h2>That’s a wrap.</h2><p className="muted">The group chat can now argue about the results in full.</p><button className="button button-primary" onClick={() => { setIndex(0); setNomineeIndex(-1); setWinnerRevealed(false); setFinished(false); setIsPlaying(true); }}>Replay ceremony</button></section>;
  }

  function skipToWinner() {
    setNomineeIndex(category.nominees.length - 1);
    setWinnerRevealed(true);
  }

  return (
    <section className={`card ceremony-stage ${winnerRevealed ? "ceremony-stage-winner" : ""}`} aria-live="polite">
      <div className="ceremony-topline">
        <div className="eyebrow">The awards ceremony</div>
        <span className="ceremony-counter">ENVELOPE {index + 1} <span aria-hidden="true">/</span> {categories.length}</span>
      </div>
      <div className="ceremony-options">
        <button className="button button-secondary button-small" onClick={() => setIsPlaying((playing) => !playing)} aria-pressed={!isPlaying}>
          {isPlaying ? "Pause ceremony" : "Resume ceremony"}
        </button>
        <button className="button button-secondary button-small" onClick={() => void toggleSound()} aria-pressed={soundEnabled}>
          {soundEnabled ? "♫ Sound on" : "♫ Turn sound on"}
        </button>
      </div>
      {soundMessage && <p className="muted small" role="status">{soundMessage}</p>}
      <div className="ceremony-progress" aria-label={`Category ${index + 1} of ${categories.length}`}>
        {categories.map((item, itemIndex) => <span key={item.id} className={itemIndex < index ? "is-complete" : itemIndex === index ? "is-current" : ""} />)}
      </div>
      <h2 className="ceremony-title">{category.title}</h2>
      {category.description && <p className="muted ceremony-description">{category.description}</p>}

      {!winnerRevealed ? (
        <div className="spotlight">
          {nominee ? (
            <article key={`${category.id}-${nominee.id}`} className="nominee-reveal">
              <div className="nominee-reveal-kicker">NOMINEE {nomineeIndex + 1} OF {category.nominees.length}</div>
              <div className="spotlight-photo-wrap"><Photo src={nominee.photo_url} name={nominee.name} /></div>
              <h3>{nominee.name}</h3>
              {nominee.citation && <p className="muted">{nominee.citation}</p>}
              <p className="nominee-reveal-whisper">And the envelope remains sealed…</p>
            </article>
          ) : (
            <div className="nominee-awaiting" key={category.id}>
              <span className="envelope-icon" aria-hidden="true">✦</span>
              <p>{category.nominees.length ? "The nominees are waiting in the wings." : "No nominees were listed for this category."}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="winner-spotlight" key={`winner-${category.id}`}>
          <div className="winner-light" aria-hidden="true" />
          <div className="winner-reveal-content">
            <div className="winner-reveal-kicker">THE ENVELOPE IS OPEN</div>
            {category.tied && <p className="notice">It’s a tie — we have co-winners!</p>}
            {category.winners.length ? category.winners.map((winner, winnerIndex) => (
              <article className="winner-reveal-card" key={winner.id} style={{ animationDelay: `${winnerIndex * 180}ms` }}>
                <div className="winner-crown" aria-hidden="true">♛</div>
                <div className="winner-label">{category.tied ? "CO-WINNER" : "AND THE WINNER IS"}</div>
                <div className="winner-photo-wrap"><Photo src={winner.photo_url} name={winner.name} /></div>
                <h3>{winner.name}</h3>
                <div className="winner-vote-line">{winner.votes} votes <span>·</span> {winner.percentage}%</div>
              </article>
            )) : <p className="notice">No votes were cast in this category.</p>}
            {category.nominees.filter((item) => !item.winner).length > 0 && (
              <div className="runner-up-list">
                {category.nominees.filter((item) => !item.winner).map((item) => (
                  <div key={item.id} className="results-nominee">
                    <span className="rank">{item.tied ? "T-" : ""}{ordinal(item.place)}</span>
                    <Photo src={item.photo_url} name={item.name} />
                    <strong>{item.name}</strong>
                    <span className="results-score">{item.votes} · {item.percentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="ceremony-controls">
        {!winnerRevealed && nomineeIndex >= 0 && !allNomineesRevealed && (
          <button className="button button-secondary button-small" onClick={skipToWinner}>Skip to winner</button>
        )}
        <span className="muted small ceremony-hint">
          {!isPlaying ? "Ceremony paused." : winnerRevealed
            ? last ? "Final category — ceremony closing shortly." : "Next category coming up."
            : nomineeIndex < 0
              ? "The ceremony will begin in a moment."
              : `${category.nominees.length - nomineeIndex - 1} nominee${category.nominees.length - nomineeIndex - 1 === 1 ? "" : "s"} still to reveal`}
        </span>
      </div>
    </section>
  );
}

function Recap({ data }: { data: ResultsData }) {
  const turnout = data.stats.registeredVoters
    ? Math.round(data.stats.participatingVoters / data.stats.registeredVoters * 100)
    : 0;
  return (
    <div className="grid recap-content">
      <section className="grid grid-two">
        <div className="card recap-stat-card"><div className="muted small">Overall turnout</div><div className="stat">{turnout}%</div><p className="muted small">{data.stats.participatingVoters} of {data.stats.registeredVoters} registered voters submitted a ballot.</p></div>
        <div className="card recap-stat-card"><div className="muted small">Most dominant winner</div>{data.stats.mostDominantWinner ? <><div className="stat">{data.stats.mostDominantWinner.percentage}%</div><p>{data.stats.mostDominantWinner.nomineeName} · {data.stats.mostDominantWinner.categoryTitle}</p></> : <p className="muted">No votes were recorded.</p>}</div>
        <div className="card recap-stat-card"><div className="muted small">Closest race</div>{data.stats.closestRace ? <><div className="stat">{data.stats.closestRace.margin} vote{data.stats.closestRace.margin === 1 ? "" : "s"}</div><p>{data.stats.closestRace.title}</p></> : <p className="muted">No close races to report.</p>}</div>
      </section>
      <section className="card recap-winners"><h2>All the winners</h2><div className="grid grid-two">{data.categories.map((category, index) => <div key={category.id} className="gold-card card recap-winner-card" style={{ animationDelay: `${index * 70}ms` }}><div className="eyebrow">{category.title}</div>{category.winners.length ? category.winners.map((winner) => <p key={winner.id}><strong>🏆 {winner.name}</strong>{category.tied && <span className="muted small"> · Co-winner</span>}</p>) : <p className="muted">No votes cast</p>}</div>)}</div></section>
    </div>
  );
}

export function Results() {
  const [data, setData] = useState<ResultsData | null>(null);
  const [event, setEvent] = useState<{ revealAt: string | null; resultsRevealed: boolean } | null>(null);
  const [mode, setMode] = useState<"ceremony" | "recap">("ceremony");
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch("/api/results");
        if (response.ok) {
          setData(await response.json());
          return;
        }
        if (response.status !== 403) {
          setError("Results could not be loaded. Please try again later.");
          return;
        }
        const eventResponse = await fetch("/api/event");
        if (!eventResponse.ok) throw new Error("Event schedule is unavailable.");
        setEvent(await eventResponse.json());
      } catch {
        setError("Results could not be loaded. Please try again later.");
      }
    }
    void load();
  }, []);

  if (!data) return error ? <p className="notice notice-error" role="alert">{error}</p> : (
    <section className="card" role="status">
      {!event ? <p>Checking the envelopes…</p> : <><h2>Still under wraps.</h2><p className="muted">The results are locked until the scheduled reveal{event.revealAt ? ` at ${new Intl.DateTimeFormat("en", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Kampala" }).format(new Date(event.revealAt))} EAT` : ""}.</p></>}
    </section>
  );

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="toolbar">
        <button className={`button button-small ${mode === "ceremony" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("ceremony")}>Reveal ceremony</button>
        <button className={`button button-small ${mode === "recap" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("recap")}>Full recap</button>
      </div>
      {mode === "ceremony" ? <Ceremony categories={data.categories} /> : <Recap data={data} />}
      {mode === "recap" && data.categories.map((category, index) => <ResultCard key={category.id} category={category} index={index} />)}
    </div>
  );
}
