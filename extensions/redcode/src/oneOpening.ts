// Opens a file on REDbridge once, however many ask at the same time, and closes it again when its tab went before the
// answer came. Without this a file could stay open there with nobody left to close it, and REDbridge would never rest.
// No VS Code imports.

export interface OpensDocuments {
  closeDocument(doc: string): Promise<void>;
}

export class OneOpening<B extends OpensDocuments, I extends { doc: string }> {
  private now: { bridge: B; promise: Promise<I> } | undefined;
  private closed = false;

  /** `open` asks REDbridge; `ready` takes the answer, and the others wait for it too. */
  run(bridge: B, open: () => Promise<I>, ready: (info: I) => Promise<void>): Promise<I> {
    if (this.now?.bridge === bridge) return this.now.promise;
    const promise = (async () => {
      this.check();
      const info = await this.kept(bridge, await open());
      await ready(info);
      return info;
    })();
    const mine = { bridge, promise };
    this.now = mine;
    const done = () => {
      if (this.now === mine) this.now = undefined;
    };
    promise.then(done, done);
    return promise;
  }

  /** An opening that is under way on this bridge. */
  under(bridge: B): Promise<I> | undefined {
    return this.now?.bridge === bridge ? this.now.promise : undefined;
  }

  /** Lets go of a file just opened when its tab is gone. */
  async kept(bridge: B, info: I): Promise<I> {
    if (this.closed) await bridge.closeDocument(info.doc).catch(() => undefined);
    this.check();
    return info;
  }

  close(): void {
    this.closed = true;
  }
  private check(): void {
    if (this.closed) throw new Error("The file was closed.");
  }
}
