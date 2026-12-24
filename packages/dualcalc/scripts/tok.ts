import { tokenize } from "../client/src/engine/tokenizer";
const code = "?→A:If A>0:Then 1◢Else -1◢IfEnd";
console.log(tokenize(code, { program: true }).map(t => `${t.type}:${t.id ?? t.text}`).join(" | "));
