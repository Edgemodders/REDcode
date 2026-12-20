// The question before a start with -modded when REDmod's files are older than the game (gameStart.ts).

import * as vscode from "vscode";
import { staleRedmod } from "./gameStart";

/** with: start with REDmod. without: start, but not with REDmod's mods. cancel: do not start. */
export type RedmodAnswer = "with" | "without" | "cancel";

/** Asks only when REDmod's files are older than the game's own. asking: called just before the question shows. */
export async function askRedmod(gamePath: string, asking?: () => void): Promise<RedmodAnswer> {
  const stale = staleRedmod(gamePath);
  if (!stale.length) return "with";
  asking?.();
  const without = "Start Without REDmod Mods";
  const anyway = "Start Anyway";
  const pick = await vscode.window.showWarningMessage(
    `REDcode: REDmod's files are older than the game (${stale.join(", ")} in r6\\cache\\modded), so the game may stop before its window appears. To build them again, move the folder r6\\cache\\modded out of the game, then deploy your REDmod mods.`,
    without,
    anyway,
  );
  return pick === without ? "without" : pick === anyway ? "with" : "cancel";
}
