// PS3's Equip: an item from TweakDB, searched as it is typed, then the slot to put it in (the item's own
// placement slots first, the right hand's at the top).
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";

const Hands = ["AttachmentSlots.WeaponRight", "AttachmentSlots.WeaponLeft"];

type Row = vscode.QuickPickItem & { path?: string };

/** The item and slot picked, or undefined when the modder closes either list. */
export async function pickItem(bridge: BridgeClient, start?: string): Promise<{ item: string; slot: string } | undefined> {
  const item = await new Promise<string | undefined>((resolve) => {
    const qp = vscode.window.createQuickPick<Row>();
    qp.title = "Equip an Item";
    qp.placeholder = "Words of the item's TweakDB name, such as cellphone or crowd shard";
    qp.value = start?.replace(/^Items\./, "") ?? "cellphone";
    qp.matchOnDescription = true;
    let asked = 0;
    let timer: NodeJS.Timeout | undefined;
    const search = (text: string) => {
      const mine = ++asked;
      qp.busy = true;
      bridge
        .tweakSearch(text, "Item", 200)
        .then((r) => {
          if (mine !== asked) return;
          qp.items = r.items.filter((x) => x.path).map((x) => ({ label: x.path!.replace(/^Items\./, ""), description: x.path!, path: x.path! }));
          if (!qp.items.length) qp.items = [{ label: `No item matches "${text}"`, alwaysShow: true }];
        })
        .catch((e: Error) => {
          if (mine === asked) qp.items = [{ label: `TweakDB: ${e.message}`, alwaysShow: true }];
        })
        .finally(() => {
          if (mine === asked) qp.busy = false;
        });
    };
    qp.onDidChangeValue((v) => {
      clearTimeout(timer);
      if (v.trim().length >= 2) timer = setTimeout(() => search(v.trim()), 250);
    });
    let done = false;
    qp.onDidAccept(() => {
      const p = qp.selectedItems[0]?.path;
      if (!p) return;
      done = true;
      resolve(p);
      qp.hide();
    });
    qp.onDidHide(() => {
      clearTimeout(timer);
      if (!done) resolve(undefined);
      qp.dispose();
    });
    qp.show();
    search(qp.value);
  });
  if (!item) return undefined;
  const record = await bridge.tweakRecord(item).catch(() => undefined);
  const own = ((record?.flats.find((f) => f.name === "placementSlots")?.value as string[] | null) ?? []).filter((s) => typeof s === "string");
  const slots = [...new Set([...Hands.filter((h) => own.includes(h)), ...own, ...Hands])];
  if (slots.length === 1) return { item, slot: slots[0] };
  const slot = await vscode.window.showQuickPick(
    slots.map((s) => ({ label: s.replace(/^AttachmentSlots\./, ""), description: own.includes(s) ? "the item's own" : undefined, slot: s })),
    { title: `Equip ${item.replace(/^Items\./, "")}: the slot`, placeHolder: "The slot the item goes in: its bone carries it" },
  );
  return slot ? { item, slot: slot.slot } : undefined;
}
