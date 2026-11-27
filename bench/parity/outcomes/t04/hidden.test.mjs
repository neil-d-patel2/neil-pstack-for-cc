import { runKey } from "../runner.mjs";

runKey(new URL("./key.json", import.meta.url), new URL("../../", import.meta.url));
