// @ts-check
// Where ABAP WRITE output goes.
//
// The transpiler runtime creates its console before anything the playground
// controls runs, and its default writes to process.stdout - which is a
// ReferenceError in a browser, thrown from inside a class constructor during
// boot (open-abap's cl_abap_typedescr WRITEs a "todo" while building its type
// cache, long before any application code exists).
//
// The build resolves the runtime's own standard-out console module to this file,
// so the default is an in-memory buffer instead. Same shape as the runtime's
// MemoryConsole - swapping the class in later would not have helped, because the
// first write happens before there is anywhere to swap it from.
//
// Bounded: the text is posted to the page with the roundtrip's answer and laid
// out in the Console tab, and a WRITE in a loop of a million passes was 35 MB
// that froze the page for five seconds. The first KEPT characters stay, what
// came after them is counted, and the count is said at the end.
export const KEPT = 500_000;

export class StandardOutConsole {
  data = "";
  dropped = 0;

  clear() {
    this.data = "";
    this.dropped = 0;
  }

  add(data) {
    const text = String(data);
    const room = KEPT - this.data.length;
    if (text.length <= room) {
      this.data = this.data + text;
      return;
    }
    if (room > 0) this.data = this.data + text.slice(0, room);
    this.dropped += text.length - Math.max(room, 0);
  }

  get() {
    return this.data;
  }

  isEmpty() {
    return this.data === "";
  }

  getTrimmed() {
    const text = this.data.split("\n").map((a) => a.trimEnd()).join("\n");
    if (this.dropped === 0) return text;
    return `${text}\n… cut here: ${this.dropped.toLocaleString("en-US")} more characters were written in this roundtrip`;
  }
}
