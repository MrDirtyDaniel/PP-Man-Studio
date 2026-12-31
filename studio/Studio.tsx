import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Mic,
  PanelsTopLeft,
  Library,
  BookOpen,
  X,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Plus,
  ArrowUpRight,
  AudioLines,
  ChevronRight,
} from "lucide-react";
import { Recorder, Action, SongChoice } from "./Recorder";
import type { GuideMeta } from "./MelodyEditor";
import { examples, guides } from "./studioData";
import "./studio.css";

const tabs = ["Record", "Builder", "Examples", "Learn"];
const icons = [Mic, PanelsTopLeft, Library, BookOpen];
const titles = [
  "Capture a take",
  "Shape your song",
  "Find a starting point",
  "Studio handbook",
];
type Props = {
  lyrics: string;
  style: string;
  isBaseModel?: boolean;
  songs?: SongChoice[];
  arrange: (s: string) => void;
  preset: (style: string, lyrics: string, bpm: number) => void;
  take: (
    file: File,
    mode: Action,
    start: number,
    end: number,
    meta?: GuideMeta,
  ) => Promise<void>;
};
const parts = [
  "Intro",
  "Verse",
  "Pre-Chorus",
  "Chorus",
  "Post-Chorus",
  "Bridge",
  "Guitar Solo",
  "Instrumental",
  "Breakdown",
  "Build-Up",
  "Drop",
  "Outro",
];
export function splitSong(text: string) {
  return (text.trim() || "[Verse 1]\n\n[Chorus]")
    .split(/\n(?=\s*\[[^\]\n]+\])/)
    .filter((x) => x.trim())
    .map((x) => {
      const m = x.trim().match(/^\[([^\]]+)\]([\s\S]*)$/);
      return { tag: m ? m[1] : "Verse", words: m ? m[2].trim() : x.trim() };
    });
}
export function Studio(props: Props) {
  const [visible, show] = useState(false);
  const [tab, T] = useState(0),
    [locked, lock] = useState(false),
    [q, Q] = useState(""),
    [category, C] = useState("All");
  const [raw, R] = useState(""),
    [plain, P] = useState(false),
    [sections, S] = useState(() => splitSong(""));
  const [notice, N] = useState(""),
    dialog = useRef<HTMLDialogElement>(null),
    drag = useRef(-1);

  const text = sections
    .map((x) => "[" + x.tag + "]\n" + x.words.trim())
    .join("\n\n")
    .trim();
  function open(i: number) {
    if (i !== 0 || dialog.current?.open) dialog.current?.scrollTo(0, 0);
    T(i);
    Q("");
    C("All");
    N("");
    if (!dialog.current?.open) {
      S(splitSong(props.lyrics));
      R(props.lyrics);
      P(false);
      show(true);
      dialog.current?.showModal();
    }
  }
  function done(msg: string) {
    dialog.current?.close();
    N(msg);
  }
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || j >= sections.length) return;
    const copy = [...sections];
    copy.splice(j, 0, ...copy.splice(i, 1));
    S(copy);
  }
  const search = (
    <input
      type="search"
      placeholder={
        tab === 2
          ? "Search styles, instruments or moods"
          : "Search the handbook"
      }
      aria-label="Search"
      value={q}
      onChange={(e) => Q(e.target.value)}
    />
  );
  const results = examples.filter(
    (x) =>
      (category === "All" || category === x[1]) &&
      x.join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  const lessons = guides.filter((x) =>
    x.join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  function nav() {
    return tabs.map((x, i) => {
      const Icon = icons[i];
      return (
        <button
          key={x}
          disabled={locked}
          onClick={() => open(i)}
          aria-pressed={dialog.current?.open && tab === i}
        >
          <Icon />
          {x}
        </button>
      );
    });
  }
  return (
    <>
      <div className="st st-dock">
        <div className="st-row">
          <strong>
            <AudioLines /> Studio
          </strong>
          <small>SONG TOOLS</small>
        </div>
        <nav>{nav()}</nav>
        {notice && <p role="status">{notice}</p>}
      </div>
      {createPortal(
        <dialog
          aria-label="Studio"
          className="st st-window"
          ref={dialog}
          onClose={() => show(false)}
          onCancel={(e) => {
            if (locked) e.preventDefault();
          }}
        >
          <header>
            <div className="st-row">
              <strong>
                <AudioLines /> Studio
              </strong>
              <button
                aria-label="Close"
                disabled={locked}
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <nav>{nav()}</nav>
          </header>
          <main key={tab}>
            <h2>{titles[tab]}</h2>
            {tab === 1 && (
              <>
                <div className="st-row">
                  <p>
                    Drag sections or use the arrows. Add a direction like
                    “Chorus - full band”.
                  </p>
                  <button
                    onClick={() => {
                      plain ? S(splitSong(raw)) : R(text);
                      P(!plain);
                    }}
                  >
                    {plain ? "Visual editor" : "Raw lyrics"}
                  </button>
                </div>
                {plain ? (
                  <textarea
                    aria-label="Song lyrics"
                    rows={14}
                    value={raw}
                    onChange={(e) => R(e.target.value)}
                  />
                ) : (
                  <>
                    <div className="st-tags">
                      {parts.map((x) => (
                        <button
                          key={x}
                          onClick={() =>
                            S([...sections, { tag: x, words: "" }])
                          }
                        >
                          <Plus />
                          {x}
                        </button>
                      ))}
                    </div>
                    {sections.map((s, i) => (
                      <article
                        key={i}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          move(drag.current, i);
                          drag.current = -1;
                        }}
                      >
                        <div className="st-row">
                          <b
                            draggable
                            onDragStart={() => (drag.current = i)}
                            onDragEnd={() => (drag.current = -1)}
                            title="Drag to reorder"
                          >
                            {String(i + 1).padStart(2, "0")}
                          </b>
                          <input
                            aria-label="Section name and direction"
                            value={s.tag}
                            onChange={(e) =>
                              S(
                                sections.map((x, k) =>
                                  i === k
                                    ? {
                                        ...x,
                                        tag: e.target.value.replace(
                                          /[\[\]]/g,
                                          "",
                                        ),
                                      }
                                    : x,
                                ),
                              )
                            }
                          />
                          <button
                            title="Move up"
                            disabled={!i}
                            onClick={() => move(i, i - 1)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            title="Move down"
                            disabled={i === sections.length - 1}
                            onClick={() => move(i, i + 1)}
                          >
                            <ArrowDown />
                          </button>
                          <button
                            title="Duplicate section"
                            onClick={() =>
                              S([
                                ...sections.slice(0, i + 1),
                                { ...s },
                                ...sections.slice(i + 1),
                              ])
                            }
                          >
                            <Copy />
                          </button>
                          <button
                            title="Remove section"
                            onClick={() => {
                              if (
                                !s.words ||
                                confirm("Remove this section and its lyrics?")
                              )
                                S(sections.filter((_, k) => k !== i));
                            }}
                          >
                            <Trash2 />
                          </button>
                        </div>
                        <textarea
                          aria-label={"Lyrics for " + s.tag}
                          value={s.words}
                          placeholder="Words to sing, or leave empty for an instrumental passage"
                          onChange={(e) =>
                            S(
                              sections.map((x, k) =>
                                k === i ? { ...x, words: e.target.value } : x,
                              ),
                            )
                          }
                        />
                      </article>
                    ))}
                  </>
                )}
                <footer>
                  <button
                    className="primary"
                    disabled={
                      plain
                        ? !raw.trim()
                        : !sections.length ||
                          sections.some((x) => !x.tag.trim())
                    }
                    onClick={() => {
                      props.arrange(plain ? raw : text);
                      done(
                        "Lyrics updated. Review the style and duration before creating.",
                      );
                    }}
                  >
                    Use lyrics <ArrowUpRight />
                  </button>
                </footer>
              </>
            )}
            {tab === 2 && (
              <>
                {search}
                <div className="st-tags">
                  {["All", ...new Set(examples.map((x) => x[1]))].map((x) => (
                    <button
                      key={x}
                      aria-pressed={category === x}
                      onClick={() => C(x)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <div className="st-grid">
                  {results.map(([title, genre, bpm, style, lyrics]) => (
                    <article key={title}>
                      <small>
                        {genre} · {bpm} BPM ·{" "}
                        {lyrics ? "VOCAL" : "INSTRUMENTAL"}
                      </small>
                      <h3>{title}</h3>
                      <p>{style}</p>
                      <button
                        onClick={() => {
                          if (
                            (props.lyrics || props.style) &&
                            !confirm(
                              "Replace the current style and lyrics and start a new 60-second song?",
                            )
                          )
                            return;
                          props.preset(style, lyrics, bpm);
                          done(
                            title + " loaded. Edit the prompt or press Create.",
                          );
                        }}
                      >
                        Use example <ArrowUpRight />
                      </button>
                    </article>
                  ))}
                </div>
                {!results.length && (
                  <p>No matches. Try another genre or search term.</p>
                )}
              </>
            )}
            {tab === 3 && (
              <>
                {search}
                {lessons.map(([name, body]) => (
                  <details key={name}>
                    <summary>
                      <ChevronRight />
                      {name}
                    </summary>
                    <p>{body}</p>
                  </details>
                ))}
                {!lessons.length && <p>Try “seed”, “guitar” or “lyrics”.</p>}
                <button className="primary" onClick={() => open(2)}>
                  Browse examples <ArrowUpRight />
                </button>
              </>
            )}
          </main>
          <div hidden={tab !== 0} className="st-take">
            <Recorder
              visible={visible && tab === 0}
              isBaseModel={props.isBaseModel}
              songs={props.songs}
              lock={lock}
              apply={async (...args) => {
                await props.take(...args);
                const meta = args[4];
                done(
                  args[1] === "Guided remix"
                    ? `Edited melody & backing ready (${meta?.bpm ?? ""} BPM · ${meta?.keyScale ?? ""}). ${
                        meta?.repeats === 2
                          ? "Repeat your chorus lines twice in Lyrics, "
                          : ""
                      }describe your genre in Style, and press Create.`
                    : args[1] === "Add before"
                      ? "Add before ready. Write your [Intro] / [Verse 1] lyrics and press Create."
                      : args[1] === "Add band (Complete)"
                        ? "Add band ready. Describe your genre & instruments in Style, then press Create."
                        : args[1] + " ready. Review Style and Lyrics before creating.",
                );
              }}
            />
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
