// PS3 (docs/design/animation-timeline.md, the phone scene's plan): the mesh an item shows when it is put in a slot,
// for the animation view to hang on the slot's bone. An item's TweakDB record names an entity (entityName); the
// factories (base\gameplay\factories.csv and ep1's, each a list of factory .csv files) give that entity's .ent;
// the .ent's first mesh component, or its first appearance's in the .app, names the mesh. Traced 2026-12-06 for
// Items.crowd_cellphone: crowd_cellphone, base\gameplay\factories\items\accessories.csv,
// base\items\light_crowd_items\locomotion\cellphone.ent, int_accessories_001__cellphone.mesh at the entity's origin.
// No VS Code imports.
import type { BridgeClient } from "./bridgeClient";

export interface ItemMesh {
  item: string;
  entity: string;
  ent: string;
  mesh: string;
  meshAppearance: string;
  /** The component's place on the item's entity, in the game's axes (metres) and its turn (x, y, z, w). */
  position: number[];
  orientation: number[];
}

const Factories = ["base\\gameplay\\factories.csv", "ep1\\gameplay\\factories.csv"];
const MeshComponents = /^ent(Skinned|Garment|Morph)?MeshComponent$/;

type Row = string[];
const text = (v: unknown): string => (v && typeof v === "object" && "$value" in v ? String((v as { $value: unknown }).$value ?? "") : typeof v === "string" ? v : String(v ?? ""));

/** Entity names to .ent paths, read once per bridge from every factory. */
const entities = new WeakMap<BridgeClient, Promise<Map<string, string>>>();

async function rows(bridge: BridgeClient, csv: string): Promise<Row[]> {
  const r = await bridge.toJson(csv);
  if (!r.json) return [];
  const root = JSON.parse(r.json).Data?.RootChunk as { compiledData?: unknown[][]; data?: unknown[][] } | undefined;
  return ((root?.compiledData?.length ? root.compiledData : root?.data) ?? []).map((row) => row.map(text));
}

function entityIndex(bridge: BridgeClient): Promise<Map<string, string>> {
  let p = entities.get(bridge);
  if (!p) {
    p = (async () => {
      const map = new Map<string, string>();
      for (const list of Factories) {
        let factories: Row[] = [];
        try {
          factories = await rows(bridge, list);
        } catch {
          continue; // ep1's list is missing without Phantom Liberty
        }
        for (const f of factories) {
          const csv = f.find((c) => /\.csv$/i.test(c));
          if (!csv) continue;
          for (const r of await rows(bridge, csv).catch(() => [] as Row[])) {
            const ent = r.find((c) => /\.ent$/i.test(c));
            if (r[0] && ent && !map.has(r[0].toLowerCase())) map.set(r[0].toLowerCase(), ent);
          }
        }
      }
      return map;
    })();
    p.catch(() => entities.delete(bridge));
    entities.set(bridge, p);
  }
  return p;
}

interface NodeLike {
  value?: unknown;
  total?: number | null;
  children?: { name: string; value?: unknown; preview?: string; type?: string }[] | null;
}

/** The first mesh component's mesh, place and appearance under a components array of an open document. */
async function meshComponent(bridge: BridgeClient, doc: string, at: string): Promise<Omit<ItemMesh, "item" | "entity" | "ent"> | undefined> {
  const list = (await bridge.getNode(doc, at, 0, 200).catch(() => undefined)) as NodeLike | undefined;
  for (const c of list?.children ?? []) {
    // An .ent's components are inline (type is the class); an .app's are handles (the preview starts with the class).
    const type = c.type && !/^handle:/.test(c.type) ? c.type : (c.preview ?? "").split(" ")[0];
    if (!MeshComponents.test(type)) continue;
    const base = `${at}.${c.name}`;
    // Components are inline in an .ent's components and handles in an .app's: try both.
    for (const p of [base, `${base}.Data`]) {
      const [mesh, app, pos, ori] = (await bridge.getNodes(doc, [`${p}.mesh`, `${p}.meshAppearance`, `${p}.localTransform.Position`, `${p}.localTransform.Orientation`]).catch(() => [])) as NodeLike[];
      const path = text((mesh?.value as { DepotPath?: unknown } | undefined)?.DepotPath ?? mesh?.value);
      if (!path || !/\.mesh$/i.test(path)) continue;
      const fixed = (n?: { value?: unknown }) => Number((n?.value as { Bits?: number } | undefined)?.Bits ?? 0) / 131072;
      const q = (ori?.value ?? {}) as { i?: number; j?: number; k?: number; r?: number };
      return {
        mesh: path,
        meshAppearance: text(app?.value) || "default",
        position: (pos?.children ?? []).slice(0, 3).map(fixed),
        orientation: [q.i ?? 0, q.j ?? 0, q.k ?? 0, q.r ?? 1],
      };
    }
  }
  return undefined;
}

/** The mesh an item shows, or why there is none. */
export async function itemMesh(bridge: BridgeClient, item: string): Promise<ItemMesh | { why: string }> {
  const record = await bridge.tweakRecord(item).catch(() => undefined);
  if (!record) return { why: `${item} is not in TweakDB` };
  const entity = text(record.flats.find((f) => f.name === "entityName")?.value);
  if (!entity || entity === "None") return { why: `${item} names no entity` };
  const ent = (await entityIndex(bridge)).get(entity.toLowerCase());
  if (!ent) return { why: `No factory lists ${entity}` };
  const d = await bridge.openDocument({ path: ent });
  try {
    const own = await meshComponent(bridge, d.doc, "components");
    if (own) return { item, entity, ent, ...own };
    // An entity whose look is in its appearances: the first's .app, that appearance's components.
    const [res, name] = (await bridge.getNodes(d.doc, ["appearances.0.appearanceResource", "appearances.0.appearanceName"]).catch(() => [])) as NodeLike[];
    const app = text((res?.value as { DepotPath?: unknown } | undefined)?.DepotPath ?? res?.value);
    if (!app || !/\.app$/i.test(app)) return { why: `${ent} has no mesh of its own and no appearance` };
    const a = await bridge.openDocument({ path: app });
    try {
      const looks = (await bridge.getNode(a.doc, "appearances", 0, 500)) as NodeLike;
      const want = text(name?.value);
      let index = 0;
      if (want) {
        const names = (await bridge.getNodes(a.doc, (looks.children ?? []).map((c) => `appearances.${c.name}.Data.name`))) as NodeLike[];
        index = Math.max(0, names.findIndex((n) => text(n.value).toLowerCase() === want.toLowerCase()));
      }
      const found = await meshComponent(bridge, a.doc, `appearances.${index}.Data.components`);
      return found ? { item, entity, ent, ...found } : { why: `${app} shows no mesh in its look ${want || "0"}` };
    } finally {
      await bridge.closeDocument(a.doc).catch(() => undefined);
    }
  } finally {
    await bridge.closeDocument(d.doc).catch(() => undefined);
  }
}
