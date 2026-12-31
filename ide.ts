import { ideHooks } from "./hooks.ts";
const action = process.argv[2];
if (action !== "install" && action !== "remove" && action !== "status")
  throw Error("install | remove | status");
console.log(ideHooks(action));
