// The part of REDcode's API EDGEanim uses (extensions/redcode/src/api.ts, docs/api.md), copied as every EDGE tool does:
// the contract, not an import. All of it is in REDcode 0.10.19.

import * as vscode from "vscode";

export interface RedcodeApi {
  readonly apiVersion: 1;
  readonly version: string;
  project(): { name: string; modName: string; dir: string } | undefined;
  readonly onDidChangeProject: vscode.Event<unknown>;
  readonly keys?: {
    ask(service: string, caller: string): Promise<string | undefined>;
    status(service: string, caller: string): Promise<{ set: boolean; access: "allowed" | "denied" | "unasked" }>;
    readonly onDidChange: vscode.Event<string>;
  };
  openAnimation?(path: string, animationName?: string): Promise<void>;
  revealInProject?(file: string): Promise<boolean>;
  packAndPlay(): Promise<"rednode" | "hot" | "installed" | undefined>;
  generateAnimation?(
    options: { prompt: string; rig?: string; length?: number; model?: string; inPlace?: boolean; upperBodyOnly?: boolean; name?: string; open?: boolean },
    caller: string,
  ): Promise<{ file: string; clip: string; cost?: number; notes: string[] }>;
}

export const RedcodeId = "edgemodders.redcode-cyberpunk";
/** The first REDcode with all of it. */
export const Needs = "0.10.16";

/** REDcode, started; or why it cannot be used, in words for the Desk. */
export async function redcode(): Promise<{ api: RedcodeApi } | { why: string }> {
  const ext = vscode.extensions.getExtension<RedcodeApi>(RedcodeId);
  if (!ext) return { why: "EDGEanim works over REDcode, which is not installed or is switched off." };
  try {
    const api = ext.isActive ? ext.exports : await ext.activate();
    if (api?.apiVersion !== 1 || !api.generateAnimation || !api.openAnimation || !api.keys) return { why: `EDGEanim needs REDcode ${Needs} or later. This one is ${api?.version ?? "older"}.` };
    return { api };
  } catch (e) {
    return { why: `REDcode did not start: ${e instanceof Error ? e.message : String(e)}` };
  }
}
