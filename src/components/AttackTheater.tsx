"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ATTACKS, ATTACK_IDS } from "@/lib/attacks";
import { chapterIndex, type Chapter, type Tone } from "@/lib/attacks/types";
import type { FixId } from "@/lib/bip54";
import { TOPICS } from "@/lib/topics";
import type { TheaterStage, View } from "@/components/three/theater-stage";
import { hasWebGL, prefersReducedMotion } from "@/components/webgl";

const VIEWS: { id: View; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "compare", label: "Side by side" },
  { id: "bip54", label: "With BIP54" },
];

const TONE: Record<Tone, string> = {
  neutral: "text-fg",
  bad: "text-danger",
  good: "text-success",
};

const HOLD = 0.02;

function chapterEnd(chapters: Chapter[], index: number, duration: number) {
  const next = chapters[index + 1];
  return next ? next.at - HOLD : duration;
}

/**
 * The 3D explainer. Each step plays and then waits, so there is time to read.
 * Text and figures are plain HTML and work without WebGL.
 */
export function AttackTheater({
  initial = "timewarp",
  locked = false,
  syncUrl = false,
}: {
  initial?: FixId;
  /** Show a single attack, without the selector. */
  locked?: boolean;
  /** Mirror the selected attack in ?scenario=. */
  syncUrl?: boolean;
}) {
  const [id, setId] = useState<FixId>(initial);
  const [view, setView] = useState<View>("compare");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [params, setParams] = useState<Record<FixId, number>>(() => ({
    timewarp: ATTACKS.timewarp.param.initial,
    poison: ATTACKS.poison.param.initial,
    merkle: ATTACKS.merkle.param.initial,
    duplicate: ATTACKS.duplicate.param.initial,
  }));
  const [status, setStatus] = useState<"idle" | "ready" | "failed">("idle");

  const rootRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<TheaterStage | null>(null);
  const latest = useRef({ id, param: params[id], view, t });
  const calm = useRef(false);

  const model = ATTACKS[id];
  const param = params[id];
  const chapters = model.chapters(param);
  const index = chapterIndex(chapters, t);
  const chapter = chapters[index]!;
  const isLast = index === chapters.length - 1;
  const finished = t >= chapterEnd(chapters, index, model.duration) - 0.001;
  const metrics = model.metrics(t, param);
  const topic = TOPICS.find((item) => item.fixId === id);

  useEffect(() => {
    latest.current = { id, param, view, t };
  }, [id, param, view, t]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    let requested = false;
    let started = false;

    const begin = () => {
      const stage = stageRef.current;
      if (started || !stage) return;
      started = true;
      // The reader may have picked a step while the scene was loading.
      const now = ATTACKS[latest.current.id];
      const list = now.chapters(latest.current.param);
      const at = chapterIndex(list, latest.current.t);
      const end = chapterEnd(list, at, now.duration);
      stage.seek(list[at]!.at);
      if (calm.current) stage.seek(end);
      else {
        setPlaying(true);
        stage.play(end);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        stageRef.current?.setActive(entry.isIntersecting);
        if (entry.isIntersecting && !requested) {
          requested = true;
          if (!hasWebGL()) {
            setStatus("failed");
            return;
          }
          calm.current = prefersReducedMotion();
          Promise.all([
            import("@/components/three/theater-stage"),
            document.fonts.ready,
          ])
            .then(([{ createTheaterStage }]) => {
              if (cancelled) return;
              const stage = createTheaterStage(mount, {
                view: latest.current.view,
                reducedMotion: calm.current,
                onTime: setT,
                onStop: () => setPlaying(false),
              });
              const now = latest.current;
              stage.load(now.id, ATTACKS[now.id].duration, now.param);
              stageRef.current = stage;
              setStatus("ready");
              const box = mount.getBoundingClientRect();
              if (box.top < window.innerHeight * 0.7) begin();
            })
            .catch((error: unknown) => {
              console.warn("3D stage unavailable:", error);
              if (!cancelled) setStatus("failed");
            });
        }
        if (entry.intersectionRatio > 0.35) begin();
      },
      { rootMargin: "300px 0px", threshold: [0, 0.36, 0.7] },
    );
    observer.observe(mount);

    return () => {
      cancelled = true;
      observer.disconnect();
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, []);

  function playChapter(target: FixId, chapterAt: number) {
    const next = ATTACKS[target];
    const list = next.chapters(params[target]);
    const from = list[chapterAt]!.at;
    const end = chapterEnd(list, chapterAt, next.duration);
    const stage = stageRef.current;
    if (!stage || calm.current) {
      stage?.seek(end);
      setT(end);
      setPlaying(false);
      return;
    }
    stage.seek(from);
    setT(from);
    setPlaying(true);
    stage.play(end);
  }

  function selectAttack(next: FixId) {
    setId(next);
    stageRef.current?.load(next, ATTACKS[next].duration, params[next]);
    playChapter(next, 0);
    if (syncUrl) window.history.replaceState(null, "", `?scenario=${next}`);
  }

  function primary() {
    if (playing) {
      stageRef.current?.pause();
      setPlaying(false);
    } else if (!finished) {
      const end = chapterEnd(chapters, index, model.duration);
      if (stageRef.current) {
        setPlaying(true);
        stageRef.current.play(end);
      } else setT(end);
    } else {
      playChapter(id, isLast ? 0 : index + 1);
    }
  }

  function changeView(next: View) {
    setView(next);
    stageRef.current?.setView(next);
  }

  function changeParam(value: number) {
    setParams((prev) => ({ ...prev, [id]: value }));
    stageRef.current?.setParam(value);
  }

  const primaryLabel = playing
    ? "Pause"
    : !finished
      ? "Play"
      : isLast
        ? "Watch again"
        : "Next step";

  return (
    <div ref={rootRef}>
      {!locked && (
        <div
          role="tablist"
          aria-label="Attack"
          className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 sm:px-8"
        >
          {ATTACK_IDS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={key === id}
              onClick={() => selectAttack(key)}
              className={`shrink-0 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-3 text-[15px] font-medium transition-colors ${
                key === id
                  ? "border-accent bg-stage text-fg"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              {ATTACKS[key].name}
            </button>
          ))}
        </div>
      )}

      <div className="relative overflow-hidden border-y border-border bg-stage">
        <div
          ref={mountRef}
          role="img"
          aria-label={`3D animation: ${model.question} Step ${index + 1}: ${chapter.title}.`}
          className={`transition-opacity duration-700 ${
            view === "compare"
              ? "h-[clamp(34rem,86svh,48rem)] lg:h-[clamp(28rem,66svh,44rem)]"
              : "h-[clamp(24rem,62svh,44rem)] lg:h-[clamp(28rem,66svh,44rem)]"
          } ${status === "ready" ? "opacity-100" : "opacity-0"}`}
        />
        {status !== "ready" && (
          <p className="absolute inset-0 grid place-items-center px-8 text-center text-fg-muted">
            {status === "failed"
              ? "This browser can't show the 3D scene. The steps and figures below still work."
              : "Loading the 3D scene…"}
          </p>
        )}
        {status === "ready" && <ViewTags view={view} />}
      </div>

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 py-5">
          <button
            type="button"
            onClick={primary}
            className="btn-primary min-w-[8.5rem]"
          >
            {primaryLabel}
          </button>

          <ol className="order-last flex w-full min-w-0 flex-1 basis-full gap-1.5 md:order-none md:basis-0">
            {chapters.map((item, i) => {
              const end = chapterEnd(chapters, i, model.duration);
              const fill = Math.min(1, Math.max(0, (t - item.at) / (end - item.at)));
              return (
                <li key={item.at} className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => playChapter(id, i)}
                    aria-current={i === index ? "step" : undefined}
                    aria-label={`Step ${i + 1}: ${item.title}`}
                    title={item.title}
                    className="group block w-full py-3"
                  >
                    <span className="block h-1.5 overflow-hidden rounded-full bg-border-strong transition-colors group-hover:bg-fg-subtle">
                      <span
                        className="block h-full origin-left rounded-full bg-accent"
                        style={{ transform: `scaleX(${fill})` }}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div
            role="radiogroup"
            aria-label="View"
            className="flex rounded-lg border border-border-strong p-1"
          >
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={view === item.id}
                onClick={() => changeView(item.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === item.id
                    ? "bg-fg text-bg"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-x-16 gap-y-10 pb-4 pt-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="lg:min-h-[19rem]" aria-live="polite">
            <p className="text-sm text-fg-subtle">
              Step {index + 1} of {chapters.length}
            </p>
            <h3 className="mt-1 text-balance font-display text-2xl font-bold sm:text-[2rem] sm:leading-tight">
              {chapter.title}
            </h3>
            <div
              className={`mt-5 grid gap-x-10 gap-y-6 ${view === "compare" ? "sm:grid-cols-2" : ""}`}
            >
              {view !== "bip54" && (
                <Explanation tone="bad" heading="Today" text={chapter.today} />
              )}
              {view !== "today" && (
                <Explanation
                  tone="good"
                  heading="With BIP54"
                  text={chapter.bip54}
                />
              )}
            </div>
          </div>

          <div>
            <table className="w-full table-fixed text-left">
              <caption className="sr-only">
                {model.name}: figures at step {index + 1}
              </caption>
              <thead>
                <tr className="text-sm text-fg-subtle">
                  <th scope="col" className="w-[36%] pb-2 font-normal">
                    Right now
                  </th>
                  <th scope="col" className="pb-2 pl-3 font-normal">
                    Today
                  </th>
                  <th scope="col" className="pb-2 pl-3 font-normal">
                    With BIP54
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((row) => (
                  <tr key={row.label} className="border-t border-border align-top">
                    <th
                      scope="row"
                      className="py-3 pr-2 text-sm font-normal leading-snug text-fg-muted"
                    >
                      {row.label}
                    </th>
                    <td
                      className={`py-3 pl-3 font-semibold leading-snug tabular-nums ${TONE[row.todayTone]}`}
                    >
                      {row.today}
                    </td>
                    <td
                      className={`py-3 pl-3 font-semibold leading-snug tabular-nums ${TONE[row.bip54Tone]}`}
                    >
                      {row.bip54}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <label className="mt-5 block rounded-xl bg-bg-elevated p-4">
              <span className="flex items-baseline justify-between gap-4">
                <span className="font-medium">{model.param.label}</span>
                <output className="shrink-0 font-semibold tabular-nums text-accent-text">
                  {model.param.format(param)}
                </output>
              </span>
              <input
                type="range"
                min={model.param.min}
                max={model.param.max}
                step={model.param.step}
                value={param}
                onChange={(e) => changeParam(Number(e.target.value))}
                className="mt-4"
              />
              <span className="mt-3 block text-sm text-fg-muted">
                {model.param.hint}
              </span>
            </label>
          </div>
        </div>

        <p className="max-w-3xl pb-2 pt-4 text-sm leading-relaxed text-fg-subtle">
          {model.note} Drag the scene to look around it.
          {!locked && topic ? (
            <>
              {" "}
              <Link
                href={`/${topic.slug}`}
                className="link"
              >
                Read the full explanation
              </Link>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function Explanation({
  tone,
  heading,
  text,
}: {
  tone: "bad" | "good";
  heading: string;
  text: string;
}) {
  return (
    <div>
      <p
        className={`mb-1.5 font-semibold ${tone === "bad" ? "text-danger" : "text-success"}`}
      >
        {heading}
      </p>
      <p className="max-w-[60ch] text-[17px] leading-relaxed text-fg-muted">
        {text}
      </p>
    </div>
  );
}

function ViewTags({ view }: { view: View }) {
  const tag =
    "pointer-events-none absolute rounded-md bg-stage/85 px-3 py-1.5 font-display text-base font-bold";
  if (view === "compare") {
    return (
      <>
        <span className={`${tag} left-4 top-4 text-danger sm:left-6`}>Today</span>
        <span
          className={`${tag} left-4 top-[calc(50%+1rem)] text-success sm:left-6 lg:left-[calc(50%+1.5rem)] lg:top-4`}
        >
          With BIP54
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-border-strong lg:inset-x-auto lg:inset-y-0 lg:left-1/2 lg:top-0 lg:h-full lg:w-px"
        />
      </>
    );
  }
  return (
    <span
      className={`${tag} left-4 top-4 sm:left-6 ${view === "today" ? "text-danger" : "text-success"}`}
    >
      {view === "today" ? "Today" : "With BIP54"}
    </span>
  );
}
