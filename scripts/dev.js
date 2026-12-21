import { local } from "./local.js";
const { url, password } = await local(true, 8787);
console.log(url, "Senha temporária local", password);
