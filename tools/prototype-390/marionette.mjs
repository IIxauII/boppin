// PROTOTYPE for #390, never merged. Firefox's own remote protocol, enough to add the extension and read the tabs.
import { connect } from "node:net";

export const marionette = async (port = 2828, seconds = 60) => {
  const until = Date.now() + seconds * 1000;
  let socket;
  for (;;) {
    socket = await new Promise((done) => {
      const s = connect(port, "127.0.0.1", () => done(s));
      s.on("error", () => done(null));
    });
    if (socket) break;
    if (Date.now() > until) throw new Error("no marionette");
    await new Promise((done) => setTimeout(done, 500));
  }
  let waiting = Buffer.alloc(0);
  let last = 0;
  const asked = new Map();
  socket.on("data", (data) => {
    waiting = Buffer.concat([waiting, data]);
    for (;;) {
      const colon = waiting.indexOf(":");
      if (colon < 0) return;
      const size = Number(waiting.subarray(0, colon));
      if (waiting.length < colon + 1 + size) return;
      const said = JSON.parse(waiting.subarray(colon + 1, colon + 1 + size));
      waiting = waiting.subarray(colon + 1 + size);
      if (!Array.isArray(said)) continue;
      const [, id, error, result] = said;
      const { done, fail } = asked.get(id) ?? {};
      asked.delete(id);
      if (error) fail?.(new Error(error.error + ": " + error.message));
      else done?.(result);
    }
  });
  const send = (name, parameters = {}) => new Promise((done, fail) => {
    const id = ++last;
    asked.set(id, { done, fail });
    const body = Buffer.from(JSON.stringify([0, id, name, parameters]));
    socket.write(Buffer.concat([Buffer.from(body.length + ":"), body]));
    setTimeout(() => asked.delete(id) && fail(new Error(name + ": no answer")), 30000);
  });
  return { send, end: () => socket.destroy() };
};
