
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey)
    : null;

export default function Home() {
  const [question, setQuestion] = useState(null);
  const [selected, setSelected] = useState(null);
  const [results, setResults] = useState(null);
  const [voted, setVoted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadQuestion() {
      if (!supabase) {
        setMessage("Our database connection needs to be configured.");
        setLoading(false);
        return;
      }

      const today = new Date().toISOString().slice(0, 10);

      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .eq("question_date", today)
        .eq("status", "published")
        .maybeSingle();

      if (error) {
        setMessage("We couldn't load today's question. Please try again.");
      } else if (!data) {
        setMessage("No question has been published for today yet.");
      } else {
        setQuestion(data);
      }

      setLoading(false);
    }

    loadQuestion();
  }, []);

  async function castVote() {
    if (!supabase || !question || selected === null) return;

    setSubmitting(true);
    setMessage("");

    let voterKey = localStorage.getItem("social-experiment-voter");

    if (!voterKey) {
      voterKey = crypto.randomUUID();
      localStorage.setItem("social-experiment-voter", voterKey);
    }

    const { error } = await supabase.from("votes").insert({
      question_id: question.id,
      voter_key: voterKey,
      option_index: selected,
    });

    if (error) {
      setMessage(
        error.code === "23505"
          ? "You've already voted on today's question."
          : "Your vote couldn't be submitted. Please try again."
      );
      setSubmitting(false);
      return;
    }

    setVoted(true);

    const { data, error: resultsError } = await supabase.rpc(
      "get_question_results",
      {
        p_question_id: question.id,
        p_voter_key: voterKey,
      }
    );

    if (!resultsError) setResults(data);
    else setMessage("Your vote is saved, but results couldn't load yet.");

    setSubmitting(false);
  }

  async function shareQuestion() {
    const shareData = {
      title: "The Social Experiment",
      text: question?.question_text || "Today's question is waiting for you.",
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {}
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(
        `${shareData.text} ${shareData.url}`
      );
      setMessage("Link copied! Share it with your friends.");
    }
  }

  const options = Array.isArray(question?.options)
    ? question.options
    : [];

  const resultRows = Array.isArray(results)
    ? results
    : Array.isArray(results?.results)
      ? results.results
      : [];

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div style={styles.brand}>
          <div style={styles.logo}>S</div>
          <span>THE SOCIAL EXPERIMENT</span>
        </div>
        <span style={styles.live}>DAILY EDITION</span>
      </header>

      <section style={styles.hero}>
        <div style={styles.eyebrow}>ONE QUESTION. EVERYONE'S OPINION.</div>
        <h1 style={styles.title}>
          Curious what
          <br />
          <span style={styles.blue}>everyone thinks?</span>
        </h1>
        <p style={styles.subtitle}>
          One question every day. Cast your vote. See where the world stands.
        </p>
      </section>

      <section style={styles.card}>
        <div style={styles.cardTop}>
          <span style={styles.tag}>
            {question?.category || "TODAY'S QUESTION"}
          </span>
          <span style={styles.date}>QUESTION OF THE DAY</span>
        </div>

        {loading ? (
          <p style={styles.status}>Loading today's question...</p>
        ) : question ? (
          <>
            <h2 style={styles.question}>{question.question_text}</h2>
            {!voted ? (
              <>
                <p style={styles.instruction}>CHOOSE YOUR ANSWER</p>
                <div style={styles.options}>
                  {options.map((option, index) => (
                    <button
                      key={index}
                      onClick={() => setSelected(index)}
                      style={{
                        ...styles.option,
                        ...(selected === index ? styles.optionSelected : {}),
                      }}
                    >
                      <span>{option}</span>
                      <span style={styles.radio}>
                        {selected === index ? "✓" : ""}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  onClick={castVote}
                  disabled={selected === null || submitting}
                  style={{
                    ...styles.voteButton,
                    opacity: selected === null || submitting ? 0.5 : 1,
                  }}
                >
                  {submitting ? "SUBMITTING..." : "CAST MY VOTE →"}
                </button>
                <p style={styles.privacy}>
                  Your vote is your choice. Results unlock after voting.
                </p>
              </>
            ) : (
              <div style={styles.success}>
                <div style={styles.check}>✓</div>
                <h3>Your vote is in.</h3>
                <p>
                  Thanks for being part of the experiment. Your answer matters.
                </p>
                {resultRows.length > 0 && (
                  <div style={styles.results}>
                    <h4>COMMUNITY RESULTS</h4>
                    {options.map((option, index) => {
                      const row = resultRows.find(
                        (item) => Number(item.option_index) === index
                      );
                      const count = Number(
                        row?.vote_count ?? row?.votes ?? row?.count ?? 0
                      );
                      const percentage = Number(
                        row?.percentage ??
                        (resultRows.length
                          ? (count /
                              Math.max(
                                1,
                                resultRows.reduce(
                                  (sum, item) =>
                                    sum +
                                    Number(
                                      item.vote_count ??
                                      item.votes ??
                                      item.count ??
                                      0
                                    ),
                                  0
                                )
                              )) *
                              100
                          : 0)
                      );

                      return (
                        <div key={index} style={styles.resultRow}>
                          <div style={styles.resultLabel}>
                            <span>{option}</span>
                            <strong>{Math.round(percentage)}%</strong>
                          </div>
                          <div style={styles.track}>
                            <div
                              style={{
                                ...styles.bar,
                                width: `${Math.min(100, percentage)}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <button onClick={shareQuestion} style={styles.shareButton}>
                  SHARE THIS QUESTION ↗
                </button>
              </div>
            )}
          </>
        ) : (
          <p style={styles.status}>
            {message || "Today's question is on its way."}
          </p>
        )}
        {message && question && <p style={styles.message}>{message}</p>}
      </section>

      <footer style={styles.footer}>
        <p>NO RIGHT ANSWERS. JUST REAL OPINIONS.</p>
        <span>THE SOCIAL EXPERIMENT © 2026</span>
      </footer>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#080b12",
    color: "#f4f6fb",
    fontFamily: "Arial, sans-serif",
    padding: "0 20px 40px",
  },
  header: {
    maxWidth: 760,
    margin: "0 auto",
    height: 76,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottom: "1px solid #1c2433",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 1.5,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 10,
    background: "#1769ff",
    display: "grid",
    placeItems: "center",
    fontSize: 20,
    fontWeight: 900,
  },
  live: {
    color: "#7e8ba3",
    fontSize: 9,
    letterSpacing: 1.5,
  },
  hero: {
    maxWidth: 650,
    margin: "65px auto 38px",
    textAlign: "center",
  },
  eyebrow: {
    color: "#4387ff",
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: 2,
    marginBottom: 20,
  },
  title: {
    fontSize: "clamp(36px, 9vw, 58px)",
    lineHeight: 1.08,
    letterSpacing: -2,
    margin: 0,
    fontWeight: 850,
  },
  blue: { color: "#4387ff" },
  subtitle: {
    color: "#929db0",
    fontSize: 15,
    lineHeight: 1.7,
    maxWidth: 390,
    margin: "18px auto 0",
  },
  card: {
    maxWidth: 540,
    margin: "0 auto",
    background: "#111824",
    border: "1px solid #253247",
    borderRadius: 20,
    padding: "25px 22px",
    boxShadow: "0 20px 70px #0007",
  },
  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  tag: {
    color: "#70a3ff",
    background: "#172b4c",
    borderRadius: 20,
    padding: "7px 11px",
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: 1,
  },
  date: {
    color: "#69768b",
    fontSize: 9,
    letterSpacing: 1,
  },
  question: {
    fontSize: 27,
    lineHeight: 1.3,
    letterSpacing: -0.6,
    margin: "30px 0",
  },
  instruction: {
    fontSize: 9,
    color: "#8794a9",
    fontWeight: 800,
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  options: { display: "grid", gap: 11 },
  option: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "17px",
    background: "#182231",
    border: "1px solid #2a394e",
    borderRadius: 12,
    color: "#f4f6fb",
    fontSize: 15,
    textAlign: "left",
    cursor: "pointer",
  },
  optionSelected: {
    border: "1px solid #4387ff",
    background: "#172d50",
  },
  radio: {
    width: 21,
    height: 21,
    border: "1px solid #53647c",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    color: "#fff",
    fontSize: 12,
  },
  voteButton: {
    width: "100%",
    marginTop: 20,
    padding: 17,
    border: 0,
    borderRadius: 11,
    background: "#2875ff",
    color: "#fff",
    fontSize: 11,
    fontWeight: 900,
    letterSpacing: 1.3,
    cursor: "pointer",
  },
  privacy: {
    textAlign: "center",
    color: "#718097",
    fontSize: 10,
    margin: "15px 0 0",
  },
  status: { color: "#aab5c6", textAlign: "center", padding: 30 },
  message: { color: "#ffb7a9", fontSize: 12, textAlign: "center" },
  success: { textAlign: "center", paddingTop: 25 },
  check: {
    width: 48,
    height: 48,
    borderRadius: "50%",
    background: "#173e35",
    color: "#65e0b0",
    display: "grid",
    placeItems: "center",
    margin: "0 auto 15px",
    fontSize: 23,
  },
  results: {
    marginTop: 30,
    padding: 18,
    background: "#0c131e",
    borderRadius: 12,
    textAlign: "left",
  },
  resultRow: { marginTop: 17 },
  resultLabel: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: 13,
    marginBottom: 8,
  },
  track: {
    height: 7,
    borderRadius: 10,
    background: "#263449",
    overflow: "hidden",
  },
  bar: {
    height: "100%",
    borderRadius: 10,
    background: "#4387ff",
  },
  shareButton: {
    width: "100%",
    marginTop: 22,
    padding: 15,
    borderRadius: 10,
    border: "1px solid #4387ff",
    background: "transparent",
    color: "#8db5ff",
    fontWeight: 800,
    fontSize: 10,
    letterSpacing: 1,
  },
  footer: {
    maxWidth: 540,
    margin: "38px auto 0",
    textAlign: "center",
    color: "#657187",
    fontSize: 9,
    letterSpacing: 1.4,
    lineHeight: 2.2,
  },
};
