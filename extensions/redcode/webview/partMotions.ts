// Plays the motions a tool gave a model (REDcode issue #68) on the parts the 3D view shows. The motions are in the
// file's own space, so each piece is put at its motion times where the file has it, whatever node it hangs under; taken
// away, every piece is where the file put it.

import * as THREE from "three";
import { advance, carryPhases, pieceMatrix, type ModelMotion, type ModelMotions, type Phases } from "../src/modelMotions";

export interface MovedPart {
  object: THREE.Mesh;
  material: string;
}

interface Piece {
  motions: ModelMotion[];
  phases: Phases;
}

export interface PartMotions {
  /** Replaces the motions in place; null (or none) puts everything back at rest. */
  set(motions: ModelMotions | null): void;
  /** Something moves, or would when played. */
  readonly any: boolean;
  /** Moves on by some seconds and puts every piece in its place. */
  step(seconds: number): void;
  /** Runs fn with every piece where the file has it, such as to measure the model. */
  atRest<T>(fn: () => T): T;
  /** Takes a world point on a part back to where that point is at rest, in the file's own space. */
  restPoint(part: MovedPart, point: THREE.Vector3): THREE.Vector3;
}

export function createPartMotions(root: THREE.Object3D, parts: MovedPart[]): PartMotions {
  root.updateMatrixWorld(true);
  const rootRest = root.matrixWorld.clone();
  const toFile = rootRest.clone().invert();
  // In the order the tree was walked, a parent before what hangs under it.
  const rest = parts.map((p) => ({ part: p, file: toFile.clone().multiply(p.object.matrixWorld) }));
  let whole: Piece | undefined;
  let moving = new Map<string, Piece>();
  let any = false;

  const matrixOf = (piece: Piece | undefined) => (piece ? new THREE.Matrix4().fromArray(pieceMatrix(piece.motions, piece.phases)) : new THREE.Matrix4());
  /** Every node made from its own place again, as the loader left it. */
  const letGo = () => {
    for (const o of [root, ...parts.map((p) => p.object)]) {
      o.matrixAutoUpdate = true;
      o.updateMatrix();
    }
    root.updateMatrixWorld(true);
  };
  const place = () => {
    root.matrixAutoUpdate = false;
    root.updateMatrix();
    root.matrix.multiply(matrixOf(whole));
    root.updateMatrixWorld(true);
    for (const { part, file } of rest) {
      const o = part.object;
      o.matrixAutoUpdate = false;
      const world = root.matrixWorld.clone().multiply(matrixOf(moving.get(part.material))).multiply(file);
      // A part with no motion under one that has: it stays where the file put it, so every part is placed by itself.
      o.matrix.copy(o.parent ? o.parent.matrixWorld.clone().invert().multiply(world) : world);
      o.updateMatrixWorld(true);
    }
  };

  return {
    set(motions) {
      const next = (before: Piece | undefined, list: ModelMotion[]): Piece => ({ motions: list, phases: carryPhases(before?.motions, before?.phases, list) });
      whole = motions?.whole?.length ? next(whole, motions.whole) : undefined;
      moving = new Map(Object.entries(motions?.parts ?? {}).map(([name, list]) => [name, next(moving.get(name), list)]));
      any = !!whole || moving.size > 0;
      if (any) place();
      else letGo();
    },
    get any() {
      return any;
    },
    step(seconds) {
      if (!any) return;
      for (const p of [whole, ...moving.values()]) if (p) p.phases = advance(p.motions, p.phases, seconds);
      place();
    },
    atRest(fn) {
      if (!any) return fn();
      letGo();
      try {
        return fn();
      } finally {
        place();
      }
    },
    restPoint(part, point) {
      const moved = rootRest.clone().multiply(matrixOf(whole)).multiply(matrixOf(moving.get(part.material)));
      return point.clone().applyMatrix4(moved.invert());
    },
  };
}
