// The Startup Editor's menu music (docs/design/startup-editor.md, SU3): its settings, with the song drawn as a wave whose two
// ends can be dragged, and the song heard as the game will play it, round after round.

import { LongestSong, readWav, roundOf, ShortestRound, songPart, songSize, type Samples } from "../src/song";
import type { FromPage, StartupSong } from "../src/startupTypes";
import { button } from "./bbKit";
import { el } from "./viewerKit";

interface Host {
  post(m: FromPage): void;
  /** A change of the song, one step of Undo for each kind that goes on. */
  change(what: string, make: (s: StartupSong) => StartupSong): void;
  remove(): void;
  /** Whether the menu has an MP4 whose sound could be taken. */
  video(): boolean | undefined;
}

const secs = (n: number) => `${Math.round(n * 10) / 10} s`;
const clock = (n: number) => `${Math.floor(n / 60)}:${(n % 60).toFixed(1).padStart(4, "0")}`;

export class SongPart {
  private song: StartupSong | undefined;
  private samples: Samples | undefined;
  private peaks: Float32Array = new Float32Array(0);
  private asked = "";
  private trouble: string | undefined;
  private readonly wave = el("canvas", "startwave");
  private box: HTMLElement | undefined;
  private readonly playButton = button("Play", "Hear it as the menu will play it, over and over (Space in the list)", () => this.toggle());
  private sound: AudioContext | undefined;
  private playing: { timer: number; frame: number; starts: { at: number; round: number; from: number; to: number }[] } | undefined;
  private changed = 0;
  /** Each drag is one step of Undo. */
  private drags = 0;

  constructor(private readonly host: Host) {
    this.wave.title = "Drag an end to where the music should start or end";
    this.wave.addEventListener("pointerdown", (e) => this.drag(e));
    new ResizeObserver(() => this.draw()).observe(this.wave);
  }

  /** The WAV of the song that was asked for. */
  async take(id: string, url: string | undefined): Promise<void> {
    if (id !== this.asked) return;
    try {
      if (!url) throw new Error("It is not in the project any more. Choose it again.");
      const got = await fetch(url);
      if (!got.ok) throw new Error("It cannot be read.");
      const samples = readWav(new Uint8Array(await got.arrayBuffer()));
      if (id !== this.asked) return;
      this.samples = samples;
      this.peaks = peaksOf(samples, 1200);
    } catch (e) {
      this.trouble = e instanceof Error ? e.message : String(e);
    }
    this.playButton.disabled = !this.samples;
    this.fill();
  }

  form(song: StartupSong | undefined): HTMLElement {
    this.song = song;
    this.box = el("div", "startform");
    if (song && song.id !== this.asked) {
      this.stop();
      this.asked = song.id;
      this.samples = this.trouble = undefined;
      this.peaks = new Float32Array(0);
      this.host.post({ type: "wantSong", id: song.id });
    }
    this.fill();
    return this.box;
  }

  private fill(): void {
    const s = this.song, box = this.box;
    if (!box) return;
    const choose = () => this.host.post({ type: "chooseSong" });
    const ofVideo = () => (this.host.video() ? [button("From the Video", "The sound of your menu video", () => this.host.post({ type: "songOfVideo" }))] : []);
    const needs = el("p", "dim", "Players need redscript and the game's REDmod, and start the game with its mods on. The Effects slider of the game sets how loud it is.");
    if (!s) {
      const tools = el("div", "starttools");
      tools.append(button("Choose Music...", "An MP3, WAV, M4A or FLAC, or a video with sound. One can be dropped on this page too", choose, "main"), ...ofVideo());
      return box.replaceChildren(el("h2", "", "Menu Music"), el("p", "", "The game plays its own song in the main menu. Choose one of yours to play there over and over in its place."), tools, needs);
    }
    const about = el("p"), strength = el("input"), says = el("span"), loud = el("label");
    const tell = () => {
      const x = this.song!;
      about.textContent = `${x.name}, ${clock(x.length)}. ${secs(x.to - x.from)} of it play, starting again after ${secs(roundOf(x))}. About ${Math.max(0.1, songSize(x)).toFixed(1)} MB in the mod.`;
      says.textContent = `Strength ${Math.round(x.strength * 100)}%`;
      for (const [k, i] of numbers) if (document.activeElement !== i) i.value = String(x[k]);
    };
    const number = (k: "from" | "to" | "join", label: string, tip: string, step: string) => {
      const l = el("label", "", label), i = el("input");
      Object.assign(i, { type: "number", min: "0", max: String(k === "join" ? 10 : s.length), step });
      i.addEventListener("change", () => {
        if (i.value !== "" && Number.isFinite(Number(i.value))) this.set(k, { [k]: Number(i.value) });
        i.value = String(this.song![k]);
      });
      l.title = tip;
      l.append(i);
      return [l, i] as const;
    };
    const [from, fromBox] = number("from", "Starts", "Where in the song it starts, in seconds", "0.1"), [to, toBox] = number("to", "Ends", "Where in the song it ends, in seconds", "0.1"), [join, joinBox] = number("join", "Join", "For so many seconds the end fades out while the start comes up again. 0 joins them as they are, for a song made to repeat", "0.5");
    const numbers = new Map([["from", fromBox], ["to", toBox], ["join", joinBox]] as const);
    this.tell = tell;
    Object.assign(strength, { type: "range", min: "10", max: "100", step: "5" });
    strength.value = String(Math.round(s.strength * 100));
    strength.addEventListener("input", () => this.set("strength", { strength: Number(strength.value) / 100 }));
    loud.title = "How loud it is. 100% is as loud as the file";
    loud.append(says, strength);
    const times = el("div", "startnumbers"), tools = el("div", "starttools"), hear = el("div", "starttools");
    times.append(from, to, join);
    hear.append(this.playButton);
    tools.append(button("Choose Another...", "Other music in its place", choose), ...ofVideo(), button("Remove", "Back to the game's own (Delete in the list)", () => this.host.remove()));
    tell();
    this.playButton.disabled = !this.samples;
    box.replaceChildren(el("h2", "", "Menu Music"), about, ...(this.trouble ? [el("p", "warn", this.trouble)] : []), this.wave, hear, times, loud, tools, needs);
    this.draw();
  }
  private tell = (): void => undefined;

  /** The host cleans what it gets in the same way (src/startupProject.ts). */
  private set(what: string, v: Partial<Pick<StartupSong, "from" | "to" | "strength" | "join">>): void {
    this.host.change(what, (s) => {
      const n = { ...s, ...v }, at = (x: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, x)) * 1000) / 1000;
      if (v.from !== undefined) n.from = at(n.from, 0, s.to - ShortestRound);
      if (v.to !== undefined) n.to = at(n.to, s.from + ShortestRound, Math.min(s.length, LongestSong));
      n.join = at(n.join, 0, Math.min(10, (n.to - n.from) / 3));
      return (this.song = n);
    });
    this.tell();
    this.draw();
    if (!this.playing) return;
    // Heard anew once a drag rests.
    clearTimeout(this.changed);
    this.changed = window.setTimeout(() => this.playing && (this.stop(), this.play()), 300);
  }

  private drag(e: PointerEvent): void {
    const s = this.song;
    if (!s || e.button) return;
    const box = this.wave.getBoundingClientRect(), at = (x: number) => Math.max(0, Math.min(1, (x - box.left) / box.width)) * s.length, t = at(e.clientX);
    // The nearer end.
    const end = Math.abs(t - s.from) <= Math.abs(t - s.to) ? "from" : "to", kind = `${end}${++this.drags}`, move = (m: PointerEvent) => this.set(kind, { [end]: Math.round(at(m.clientX) * 10) / 10 });
    const stop = () => {
      this.wave.removeEventListener("pointermove", move);
      this.wave.removeEventListener("pointerup", stop);
      this.wave.removeEventListener("pointercancel", stop);
    };
    this.wave.setPointerCapture(e.pointerId);
    this.wave.addEventListener("pointermove", move);
    this.wave.addEventListener("pointerup", stop);
    this.wave.addEventListener("pointercancel", stop);
    move(e);
    e.preventDefault();
  }

  private draw(): void {
    const s = this.song, c = this.wave, w = Math.round(c.clientWidth * devicePixelRatio), h = Math.round(c.clientHeight * devicePixelRatio);
    if (!s || !w || !h) return;
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    const g = c.getContext("2d")!, css = getComputedStyle(c), color = (n: string) => css.getPropertyValue(n).trim() || "#888", x = (t: number) => (t / s.length) * w;
    g.clearRect(0, 0, w, h);
    const n = this.peaks.length, bar = Math.max(1, Math.round(2 * devicePixelRatio));
    for (let i = 0; i < w; i += bar + 1) {
      const t = (i / w) * s.length, inside = t >= s.from && t <= s.to, size = n ? this.peaks[Math.min(n - 1, Math.floor((i / w) * n))]! : 0;
      const fade = s.join && inside ? Math.min(1, (t - s.from) / s.join, (s.to - t) / s.join) : 1, tall = Math.max(1, size * h * 0.92 * (inside ? 0.25 + 0.75 * s.strength * fade : 1));
      g.fillStyle = color(inside ? "--accent" : "--dim");
      g.globalAlpha = inside ? 1 : 0.35;
      g.fillRect(i, (h - tall) / 2, bar, tall);
    }
    g.globalAlpha = 1;
    g.fillStyle = color("--accent");
    for (const t of [s.from, s.to]) g.fillRect(Math.min(w - 2 * devicePixelRatio, Math.max(0, x(t) - devicePixelRatio)), 0, 2 * devicePixelRatio, h);
    // Where it is, twice while its end goes over into its start.
    const now = this.sound?.currentTime ?? 0;
    g.fillStyle = css.color;
    for (const r of this.playing?.starts ?? []) if (now >= r.at && now < r.at + r.to - r.from) g.fillRect(x(r.from + now - r.at), 0, devicePixelRatio, h);
  }

  toggle(): void {
    if (this.playing) this.stop();
    else this.play();
  }
  private play(): void {
    const { song, samples } = this;
    if (!song || !samples) return;
    const sound = (this.sound ??= new AudioContext()), part = songPart(samples, song), n = part.data.length / 2, buffer = sound.createBuffer(2, n, part.rate);
    for (const side of [0, 1]) {
      const to = buffer.getChannelData(side);
      for (let i = 0; i < n; i++) to[i] = part.data[i * 2 + side]! / 32768;
    }
    void sound.resume();
    const round = roundOf(song), playing = (this.playing = { timer: 0, frame: 0, starts: [] as { at: number; round: number; from: number; to: number }[] });
    let next = sound.currentTime + 0.05;
    const more = () => {
      // A round is set going a little before its time, so that it is on time.
      while (next < sound.currentTime + 1) {
        const one = sound.createBufferSource();
        one.buffer = buffer;
        one.connect(sound.destination);
        one.start(next);
        this.sources.add(one);
        one.onended = () => this.sources.delete(one);
        playing.starts = [...playing.starts.slice(-1), { at: next, round, from: song.from, to: song.to }];
        next += round;
      }
    };
    more();
    playing.timer = window.setInterval(more, 250);
    const tick = () => {
      playing.frame = requestAnimationFrame(tick);
      this.draw();
    };
    tick();
    this.playButton.textContent = "Stop";
  }
  private readonly sources = new Set<AudioBufferSourceNode>();
  stop(): void {
    clearTimeout(this.changed);
    if (!this.playing) return;
    clearInterval(this.playing.timer);
    cancelAnimationFrame(this.playing.frame);
    this.playing = undefined;
    for (const s of this.sources) s.stop();
    this.sources.clear();
    this.playButton.textContent = "Play";
    this.draw();
  }
  close(): void {
    this.stop();
    void this.sound?.close();
    this.sound = undefined;
  }
}

/** The loudest sample of each of `n` stretches, 0 to 1, with the loudest of all at 1. */
function peaksOf({ data }: Samples, n: number): Float32Array {
  const out = new Float32Array(n), step = data.length / n;
  let most = 0.01;
  for (let i = 0; i < n; i++) {
    let top = 0;
    for (let k = Math.floor(i * step); k < (i + 1) * step; k++) top = Math.max(top, Math.abs(data[k]!));
    out[i] = top / 32768;
    most = Math.max(most, out[i]!);
  }
  return out.map((p) => p / most);
}
