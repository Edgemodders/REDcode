// A tool's materials on every copy of a game mesh in the sector view (REDcode issue #35,
// docs/design/sector-plugins.md, P4): what each overlay asks for, rendered by the host one after another (EDGEmat's
// maps, or REDcode's with EDGEmat's renderer), and put on the copies through WorldView.dressMesh. A hidden overlay
// keeps what was rendered, so showing it again is at once.

import * as THREE from "three";
import type { MeshDress, OverlayMeshLook, WorldView } from "../../../packages/world-view/src/page";
import { disposeLive, renderedMaterial, setLiveUniforms, type RenderedMaps, type TextureOf } from "./renderedMaterial";

/** What the host renders for one appearance of a mesh, or of its changed copy. */
export interface RenderedLook {
  /** The material of each submesh. */
  chunkMaterials: string[];
  maps?: Record<string, RenderedMaps>;
  mapsError?: string;
}

/** EDGEmat changed a material: of which mesh (its file or game path; any when not given), and a live one's numbers. */
export interface MaterialChange {
  mesh?: string;
  uniforms?: Record<string, Record<string, number | number[]>>;
}

/** A part with no material that could be rendered. */
export const plainPart = () => new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0, roughness: 0.8 });

/** Loads rendered maps as textures, and adds each to what the caller disposes of. */
export function texturesInto(made: { dispose(): void }[]): TextureOf {
  return async (png, colour) => {
    if (!png) return null;
    const bytes = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    try {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.flipY = false; // the glTF UV convention
      t.wrapS = t.wrapT = THREE.RepeatWrapping; // the game repeats textures past 0 to 1
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      made.push(t);
      return t;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
}

/** A mesh is drawn in at most this many of its appearances with materials: each is rendered and held in memory. */
const MaxAppearances = 24;

interface Rendered {
  mesh: string;
  appearance: string;
  file?: string;
  state: "waiting" | "ready" | "failed";
  why?: string;
  /** Names of materials that could not be rendered. */
  missing: string[];
  dress?: Omit<MeshDress, "appearance">;
  byName: Map<string, THREE.Material>;
  made: { dispose(): void }[];
  queued: boolean;
}

interface Asked {
  looks: OverlayMeshLook[];
  visible: boolean;
}

export interface LookNotes {
  waiting: boolean;
  /** A line for each that is not as asked. */
  lines: string[];
}

export function createMeshLooks(o: {
  view: Pick<WorldView, "dressMesh">;
  render(mesh: string, appearance: string, file?: string): Promise<RenderedLook>;
  /** The appearances a mesh's drawn copies have, by its path in lower case; "" for a copy with none. */
  appearances(mesh: string): string[];
  /** Something was rendered, or could not be. */
  changed(): void;
}) {
  const asked = new Map<string, Asked>();
  const pool = new Map<string, Rendered>();
  /** What each mesh wears now: nothing is drawn again when it is the same. */
  const worn = new Map<string, string>();
  const queue: string[] = [];
  let running = false;
  let alive = true;

  const keyOf = (mesh: string, appearance: string, file?: string) => `${file ?? ""}|${mesh}|${appearance}`.toLowerCase();
  const empty = (x: Rendered) => {
    for (const m of x.made.splice(0)) m.dispose();
  };

  /** The appearances a look is for, among those drawn. */
  const appliesTo = (l: OverlayMeshLook): string[] => {
    const here = o.appearances(l.mesh.toLowerCase());
    return l.appearance === undefined ? here : here.filter((a) => a.toLowerCase() === l.appearance!.toLowerCase());
  };

  const enqueue = (key: string) => {
    const x = pool.get(key)!;
    if (x.queued) return;
    x.queued = true;
    queue.push(key);
    void run();
  };

  const run = async () => {
    if (running) return;
    running = true;
    try {
      while (alive && queue.length) {
        const key = queue.shift()!;
        const x = pool.get(key);
        if (!x) continue;
        x.queued = false;
        const made: { dispose(): void }[] = [];
        const byName = new Map<string, THREE.Material>();
        try {
          const r = await o.render(x.mesh, x.appearance, x.file);
          const rest = plainPart();
          made.push(rest);
          const texture = texturesInto(made);
          const names = [...new Set(r.chunkMaterials.filter((n) => n))];
          for (const name of names) {
            const maps = r.maps?.[name];
            if (!maps) continue;
            const m = await renderedMaterial(maps, texture);
            byName.set(name, m);
            made.push({ dispose: () => disposeLive(m) }, m);
          }
          if (!alive || !pool.has(key)) {
            for (const m of made) m.dispose();
            continue;
          }
          if (!byName.size) throw new Error(r.mapsError ?? "none of its materials could be rendered");
          const old = x.made.splice(0);
          x.made = made;
          x.byName = byName;
          x.missing = names.filter((n) => !byName.has(n));
          x.dress = { materials: r.chunkMaterials.map((n) => byName.get(n)), rest };
          x.state = "ready";
          x.why = undefined;
          // Asked for again while it was rendered: this one shows until the next is there.
          dress(x.mesh, true);
          for (const m of old) m.dispose();
        } catch (e) {
          for (const m of made) m.dispose();
          // What it wore before stays on.
          x.why = e instanceof Error ? e.message : String(e);
          if (x.state !== "ready") x.state = "failed";
        }
        o.changed();
      }
    } finally {
      running = false;
    }
  };

  /** Puts on a mesh's copies what the visible overlays ask for, as far as it is rendered; asks for the rest. */
  const dress = (mesh: string, anew = false) => {
    const lower = mesh.toLowerCase();
    const by = new Map<string, Rendered>();
    // The overlay given last counts where two name one mesh; in one, the appearance named before all of them.
    for (const a of [...asked.values()].reverse()) {
      if (!a.visible) continue;
      const own = a.looks.filter((l) => l.mesh.toLowerCase() === lower).sort((x, y) => Number(x.appearance === undefined) - Number(y.appearance === undefined));
      for (const l of own)
        for (const app of appliesTo(l).slice(0, MaxAppearances)) {
          if (by.has(app)) continue;
          const wears = l.wears ?? app;
          const key = keyOf(l.mesh, wears, l.file);
          let x = pool.get(key);
          if (!x) {
            pool.set(key, (x = { mesh: l.mesh, appearance: wears, ...(l.file ? { file: l.file } : {}), state: "waiting", missing: [], byName: new Map(), made: [], queued: false }));
            enqueue(key);
          }
          by.set(app, x);
        }
    }
    const ready = [...by].filter(([, x]) => x.dress);
    const now = ready.map(([app, x]) => `${app}=${keyOf(x.mesh, x.appearance, x.file)}`).join("\n");
    if (!anew && now === (worn.get(lower) ?? "")) return;
    if (ready.length) worn.set(lower, now);
    else worn.delete(lower);
    o.view.dressMesh(mesh, ready.length ? ready.map(([app, x]) => ({ appearance: app, ...x.dress! })) : null);
  };

  /** What no overlay asks for any more, hidden ones included, is let go of. */
  const tidy = () => {
    const needed = new Set<string>();
    for (const a of asked.values()) for (const l of a.looks) for (const app of appliesTo(l)) needed.add(keyOf(l.mesh, l.wears ?? app, l.file));
    for (const [key, x] of [...pool])
      if (!needed.has(key)) {
        pool.delete(key);
        empty(x);
      }
  };
  const settle = (meshes: Iterable<string>) => {
    for (const m of new Map([...meshes].map((x) => [x.toLowerCase(), x])).values()) dress(m);
    tidy();
  };
  const meshesOf = (overlay: string) => asked.get(overlay)?.looks.map((l) => l.mesh) ?? [];

  return {
    /** An overlay's meshes, given anew: each is rendered again, and what it wore stays until then. */
    set(overlay: string, looks: OverlayMeshLook[], visible: boolean): void {
      const before = meshesOf(overlay);
      asked.delete(overlay);
      if (looks.length) asked.set(overlay, { looks, visible });
      for (const l of looks) for (const app of appliesTo(l)) if (pool.has(keyOf(l.mesh, l.wears ?? app, l.file))) enqueue(keyOf(l.mesh, l.wears ?? app, l.file));
      settle([...before, ...looks.map((l) => l.mesh)]);
    },
    show(overlay: string, visible: boolean): void {
      const a = asked.get(overlay);
      if (!a || a.visible === visible) return;
      a.visible = visible;
      settle(meshesOf(overlay));
    },
    /** More copies of a mesh came, perhaps in another appearance, or some went. */
    copies(mesh?: string): void {
      const all = [...asked.values()].flatMap((a) => a.looks.map((l) => l.mesh));
      const which = mesh === undefined ? all : all.filter((m) => m.toLowerCase() === mesh.toLowerCase());
      if (which.length) settle(which);
    },
    /** EDGEmat changed a material: what shows it is rendered again, or a live one's numbers set. */
    refresh(change?: MaterialChange): void {
      const norm = (p: string) => p.replace(/\//g, "\\").toLowerCase();
      const changed = change?.mesh ? norm(change.mesh) : undefined;
      const live = change?.uniforms ? Object.entries(change.uniforms) : [];
      for (const [key, x] of pool) {
        const own = norm(x.mesh);
        if (changed && !(x.file ? changed === norm(x.file) : changed === own || changed.endsWith(`\\${own}`))) continue;
        if (live.length && live.every(([name]) => x.byName.has(name)) && live.every(([name, values]) => setLiveUniforms(x.byName.get(name)!, values))) continue;
        enqueue(key);
      }
    },
    /** all: everything is drawn by now, so a mesh with no copies has none. */
    notes(overlay: string, all: boolean): LookNotes {
      const a = asked.get(overlay);
      const out: LookNotes = { waiting: false, lines: [] };
      for (const l of a?.looks ?? []) {
        const name = l.mesh.slice(l.mesh.lastIndexOf("\\") + 1);
        const apps = appliesTo(l);
        if (!apps.length && all) out.lines.push(`${name}: no copy of it is drawn here${l.appearance === undefined ? "" : ` in the appearance ${l.appearance}`}`);
        if (apps.length > MaxAppearances) out.lines.push(`${name}: in ${MaxAppearances} of its ${apps.length} appearances here`);
        const said = new Set<Rendered>();
        for (const app of apps) {
          const x = pool.get(keyOf(l.mesh, l.wears ?? app, l.file));
          if (!x || said.has(x)) continue;
          said.add(x);
          if (x.queued || x.state === "waiting") out.waiting ||= !!a?.visible;
          if (x.why) out.lines.push(`${name} (${x.appearance || "default"}): ${x.why}`);
          else if (x.missing.length) out.lines.push(`${name} (${x.appearance || "default"}): not rendered: ${x.missing.join(", ")}`);
        }
      }
      return out;
    },
    dispose(): void {
      alive = false;
      for (const x of pool.values()) empty(x);
      pool.clear();
    },
  };
}
