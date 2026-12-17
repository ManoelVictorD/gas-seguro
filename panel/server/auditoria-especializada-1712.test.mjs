// Regressão AUD-04 (auditoria especializada 17/12/2026): axe serious
// color-contrast no painel (badge 4,45:1, code 4,12:1, botões 3,55:1).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("auditoria especializada 17/12 — contraste do painel", () => {
  it("verde seguro e laranja de texto têm contraste AA sobre #1f2937", () => {
    assert.match(css, /--verde-seguro: #22c55e/);
    assert.match(css, /--laranja: #fb923c/);
  });
  it("botão usa fundo escuro para o texto branco passar AA", () => {
    assert.match(css, /button \{[^}]*background: var\(--laranja-escuro\)/s);
  });
});
