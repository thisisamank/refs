import { tokenize, type Token } from "./lexer.ts";

export type SymbolKind = "function" | "class" | "method" | "field" | "interface" | "type" | "enum" | "const";

export interface OutlineSymbol {
  readonly name: string;
  readonly kind: SymbolKind;
  /** The index of the class that holds this member, or null for a top-level declaration. */
  readonly parent: number | null;
  readonly start: number;
  readonly end: number;
  readonly exported: boolean;
  readonly doc: string | null;
}

/** A name used inside a declaration. `member` marks `this.name`, which points at a member of the enclosing class. */
export interface Reference {
  readonly name: string;
  readonly member: boolean;
  readonly call: boolean;
  readonly construct: boolean;
  readonly line: number;
}

export interface ImportBinding {
  readonly local: string;
  readonly module: string;
  /** The exported name, `default`, or `*` for a namespace import. */
  readonly imported: string;
}

/** `export { local as exported }`, `export { imported as exported } from "module"`, or `export * from "module"` (exported `*`). */
export interface ExportBinding {
  readonly exported: string;
  readonly local?: string;
  readonly module?: string;
  readonly imported?: string;
}

export interface FileOutline {
  readonly symbols: readonly OutlineSymbol[];
  /** The names each symbol uses, by the symbol's index. */
  readonly references: readonly (readonly Reference[])[];
  readonly imports: readonly ImportBinding[];
  readonly exports: readonly ExportBinding[];
}

const MODIFIERS = new Set(["declare", "async", "abstract", "default"]);
const MEMBER_MODIFIERS = new Set(["static", "public", "private", "protected", "readonly", "abstract", "override", "declare", "async", "accessor"]);
const STATEMENT_START = new Set(["export", "import", "const", "let", "var", "function", "class", "interface", "type", "enum", "declare", "async", "abstract"]);
const OPEN: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const KEYWORDS = new Set(
  "abstract any as async await boolean break case catch class const constructor continue debugger declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface is keyof let module namespace never new null number object of package private protected public readonly return satisfies set static string super switch symbol this throw true try type typeof undefined unique unknown var void while with yield".split(" "),
);
const MAX_DOC = 240;

/** Reads the declarations of one TypeScript or JavaScript file: its top-level symbols, class members, imports, exports and the names each symbol uses. */
export function outline(source: string): FileOutline {
  return new Outliner(tokenize(source)).run();
}

class Outliner {
  readonly #tokens: readonly Token[];
  readonly #symbols: OutlineSymbol[] = [];
  readonly #ranges: [number, number][] = [];
  readonly #imports: ImportBinding[] = [];
  readonly #exports: ExportBinding[] = [];

  constructor(tokens: readonly Token[]) {
    this.#tokens = tokens;
  }

  run(): FileOutline {
    let p = 0;
    while (p < this.#tokens.length) p = this.#statement(p);
    return { symbols: this.#symbols, references: this.#ranges.map(([from, to], index) => this.#references(from, to, index)), imports: this.#imports, exports: this.#exports };
  }

  #text(p: number): string | undefined {
    return this.#tokens[p]?.text;
  }

  /** The index of the token that closes the bracket opened at `p`. */
  #close(p: number): number {
    const want = OPEN[this.#text(p)!];
    const stack = [want];
    let q = p + 1;
    while (q < this.#tokens.length && stack.length) {
      const t = this.#tokens[q];
      if (t.kind === "punct") {
        if (OPEN[t.text]) stack.push(OPEN[t.text]);
        else if (t.text === stack[stack.length - 1]) stack.pop();
      }
      q++;
    }
    return Math.min(q - 1, this.#tokens.length - 1);
  }

  /** The last token of the statement that starts at `p`: a semicolon at depth 0, or the token before a new statement on a later line. */
  #statementEnd(p: number, stopAtBlock = false): number {
    let q = p;
    while (q < this.#tokens.length) {
      const t = this.#tokens[q];
      if (t.kind === "punct" && OPEN[t.text]) {
        const close = this.#close(q);
        if (stopAtBlock && t.text === "{" && this.#endsAfterBlock(close)) return close;
        q = close + 1;
        if (this.#newStatementAt(q, this.#tokens[close].line)) return close;
        continue;
      }
      if (t.kind === "punct" && (t.text === ";" || t.text === "}")) return t.text === ";" ? q : q - 1;
      if (this.#newStatementAt(q + 1, t.line)) return q;
      q++;
    }
    return this.#tokens.length - 1;
  }

  #endsAfterBlock(close: number): boolean {
    const next = this.#tokens[close + 1];
    return !next || next.line > this.#tokens[close].line || next.text === ";";
  }

  #newStatementAt(q: number, line: number): boolean {
    const next = this.#tokens[q];
    return !!next && next.line > line && next.kind === "name" && STATEMENT_START.has(next.text) && this.#text(q + 1) !== "(" && this.#text(q + 1) !== ".";
  }

  #statement(p: number): number {
    const t = this.#tokens[p];
    if (t.text === "import" && this.#text(p + 1) !== "(" && this.#text(p + 1) !== ".") return this.#import(p);
    if (t.text === "export") return this.#export(p);
    if (t.kind === "name" && this.#isDeclaration(p)) return this.#declaration(p, false, t.comment);
    return this.#statementEnd(p) + 1;
  }

  #isDeclaration(p: number): boolean {
    let q = p;
    while (MODIFIERS.has(this.#text(q) ?? "") && this.#tokens[q + 1]?.kind === "name") q++;
    const word = this.#text(q);
    if (word === "function" || word === "class" || word === "enum") return true;
    if (word === "interface" || word === "type") return this.#tokens[q + 1]?.kind === "name";
    return (word === "const" || word === "let" || word === "var") && this.#tokens[q + 1]?.kind === "name" && this.#text(q + 1) !== "enum";
  }

  #import(p: number): number {
    const end = this.#statementEnd(p);
    const from = this.#moduleOf(p, end);
    if (from === null) return end + 1;
    let q = p + 1;
    if (this.#text(q) === "type" && this.#text(q + 1) !== "from" && this.#text(q + 1) !== ",") q++;
    while (q <= end) {
      const t = this.#tokens[q];
      if (t.text === "from" || t.kind === "string") break;
      if (t.text === "*" && this.#text(q + 1) === "as") {
        this.#imports.push({ local: this.#text(q + 2)!, module: from, imported: "*" });
        q += 3;
      } else if (t.text === "{") {
        const close = this.#close(q);
        for (const [name, alias] of this.#bindings(q + 1, close)) this.#imports.push({ local: alias, module: from, imported: name });
        q = close + 1;
      } else if (t.kind === "name") {
        this.#imports.push({ local: t.text, module: from, imported: "default" });
        q++;
      } else q++;
    }
    return end + 1;
  }

  /** The names of a `{ a, b as c, type d }` list, as [name, alias] pairs. */
  #bindings(from: number, to: number): [string, string][] {
    const out: [string, string][] = [];
    let q = from;
    while (q < to) {
      if (this.#text(q) === "type" && this.#tokens[q + 1]?.kind === "name" && this.#text(q + 1) !== "as") q++;
      const name = this.#tokens[q];
      if (name?.kind === "name" || name?.kind === "string") {
        const alias = this.#text(q + 1) === "as" ? this.#text(q + 2)! : name.text;
        out.push([name.text.replace(/^['"]|['"]$/g, ""), alias]);
        q += this.#text(q + 1) === "as" ? 3 : 1;
      }
      while (q < to && this.#text(q) !== ",") q++;
      q++;
    }
    return out;
  }

  #moduleOf(from: number, to: number): string | null {
    for (let q = from; q <= to; q++) if (this.#tokens[q].kind === "string") return this.#tokens[q].text.slice(1, -1);
    return null;
  }

  #export(p: number): number {
    const next = this.#text(p + 1);
    if (next === "*") {
      const end = this.#statementEnd(p);
      const module = this.#moduleOf(p, end);
      const alias = this.#text(p + 2) === "as" ? this.#text(p + 3)! : "*";
      if (module) this.#exports.push(alias === "*" ? { exported: "*", module } : { exported: alias, module, imported: "*" });
      return end + 1;
    }
    const brace = next === "{" ? p + 1 : next === "type" && this.#text(p + 2) === "{" ? p + 2 : -1;
    if (brace >= 0) {
      const close = this.#close(brace);
      const end = this.#statementEnd(close + 1 <= this.#tokens.length - 1 ? close : p);
      const module = this.#text(close + 1) === "from" ? this.#tokens[close + 2]?.text.slice(1, -1) : undefined;
      for (const [name, alias] of this.#bindings(brace + 1, close)) this.#exports.push(module ? { exported: alias, module, imported: name } : { exported: alias, local: name });
      return Math.max(end, close) + 1;
    }
    if (next === "default") {
      if (this.#isDeclaration(p + 2) || this.#text(p + 2) === "function" || this.#text(p + 2) === "class") {
        const before = this.#symbols.length;
        const end = this.#declaration(p + 2, true, this.#tokens[p].comment);
        const declared = this.#symbols[before];
        if (declared) this.#exports.push({ exported: "default", local: declared.name });
        return end;
      }
      const end = this.#statementEnd(p);
      if (end === p + 2 || (end === p + 3 && this.#text(end) === ";")) {
        if (this.#tokens[p + 2]?.kind === "name") this.#exports.push({ exported: "default", local: this.#text(p + 2)! });
      }
      return end + 1;
    }
    if (this.#isDeclaration(p + 1)) return this.#declaration(p + 1, true, this.#tokens[p].comment);
    return this.#statementEnd(p) + 1;
  }

  #declaration(p: number, exported: boolean, doc: string | undefined): number {
    let q = p;
    while (MODIFIERS.has(this.#text(q) ?? "") && this.#tokens[q + 1]?.kind === "name") q++;
    const word = this.#text(q)!;
    if (word === "function") {
      if (this.#text(q + 1) === "*") q++;
      const name = this.#tokens[q + 1];
      const end = this.#statementEnd(q, true);
      if (name?.kind === "name") this.#add(name.text, "function", null, p, end, exported, doc);
      return end + 1;
    }
    if (word === "class") {
      const name = this.#tokens[q + 1]?.kind === "name" && this.#text(q + 1) !== "extends" ? this.#text(q + 1)! : null;
      let open = q + 1;
      while (open < this.#tokens.length && this.#text(open) !== "{") open = this.#text(open) === "(" || this.#text(open) === "[" ? this.#close(open) + 1 : open + 1;
      const close = this.#close(open);
      if (name) {
        const index = this.#add(name, "class", null, p, close, exported, doc);
        this.#members(open + 1, close, index);
      }
      return close + 1;
    }
    if (word === "interface" || word === "enum") {
      let open = q + 2;
      while (open < this.#tokens.length && this.#text(open) !== "{") open++;
      const close = this.#close(open);
      this.#add(this.#text(q + 1)!, word === "enum" ? "enum" : "interface", null, p, close, exported, doc);
      return close + 1;
    }
    if (word === "type") {
      const end = this.#statementEnd(q);
      this.#add(this.#text(q + 1)!, "type", null, p, end, exported, doc);
      return end + 1;
    }
    const end = this.#statementEnd(q);
    const name = this.#tokens[q + 1];
    if (name?.kind === "name") {
      let eq = q + 2;
      while (eq < end && this.#text(eq) !== "=") eq = OPEN[this.#text(eq) ?? ""] ? this.#close(eq) + 1 : eq + 1;
      this.#add(name.text, this.#isFunctionValue(eq + 1) ? "function" : "const", null, p, end, exported, doc);
    }
    return end + 1;
  }

  #isFunctionValue(p: number): boolean {
    let q = p;
    if (this.#text(q) === "async") q++;
    if (this.#text(q) === "function") return true;
    if (this.#text(q) === "<") while (q < this.#tokens.length && this.#text(q) !== "(") q++;
    if (this.#text(q) === "(") {
      const close = this.#close(q);
      let after = close + 1;
      if (this.#text(after) === ":") while (after < this.#tokens.length && this.#text(after) !== "=>" && this.#text(after) !== ";" && this.#text(after) !== "{") after++;
      return this.#text(after) === "=>";
    }
    return this.#tokens[q]?.kind === "name" && this.#text(q + 1) === "=>";
  }

  #members(from: number, to: number, parent: number) {
    let q = from;
    while (q < to) {
      const first = q;
      const doc = this.#tokens[q].comment;
      if (this.#text(q) === ";" || this.#text(q) === ",") {
        q++;
        continue;
      }
      while (this.#text(q)?.startsWith("@")) q = this.#text(q + 1) === "(" ? this.#close(q + 1) + 1 : q + 1;
      while (q < to && (MEMBER_MODIFIERS.has(this.#text(q)!) || ((this.#text(q) === "get" || this.#text(q) === "set") && this.#tokens[q + 1]?.kind === "name") || this.#text(q) === "*")) q++;
      const name = this.#tokens[q];
      if (!name || q >= to) break;
      if (name.text === "[") {
        q = this.#memberEnd(this.#close(q) + 1, to) + 1;
        continue;
      }
      const after = this.#text(q + 1);
      const method = after === "(" || after === "<" || (after === "?" && this.#text(q + 2) === "(");
      const end = method ? this.#methodEnd(q + 1, to) : this.#memberEnd(q + 1, to);
      if (name.kind === "name" || name.kind === "string") this.#add(name.text.replace(/^['"]|['"]$/g, ""), method ? "method" : "field", parent, first, end, false, doc);
      q = end + 1;
    }
  }

  #methodEnd(p: number, to: number): number {
    let q = p;
    while (q < to) {
      const t = this.#text(q)!;
      if (t === ";") return q;
      if (t === "{") {
        const close = this.#close(q);
        if (this.#text(close + 1) !== "|" && this.#text(close + 1) !== "&" && this.#text(close + 1) !== "[") {
          const prev = this.#text(q - 1);
          if (prev === ")" || prev === ">" || this.#tokens[q - 1]?.kind === "name" || prev === "]" || prev === "}") return close;
        }
        q = close + 1;
        continue;
      }
      q = OPEN[t] ? this.#close(q) + 1 : q + 1;
    }
    return to - 1;
  }

  #memberEnd(p: number, to: number): number {
    let q = p;
    while (q < to) {
      const t = this.#tokens[q];
      if (t.text === ";") return q;
      if (OPEN[t.text]) {
        const close = this.#close(q);
        q = close + 1;
        if (this.#tokens[q] && this.#tokens[q].line > this.#tokens[close].line && this.#text(q) !== "." && this.#text(q) !== "?.") return close;
        continue;
      }
      if (this.#tokens[q + 1] && this.#tokens[q + 1].line > t.line && q + 1 < to && !OPEN[t.text] && !/^[=,.:|&?+\-*/(<]$/.test(t.text) && !/^[=.,:|&?)]/.test(this.#text(q + 1)!)) return q;
      q++;
    }
    return to - 1;
  }

  #add(name: string, kind: SymbolKind, parent: number | null, from: number, to: number, exported: boolean, doc: string | undefined): number {
    this.#symbols.push({ name, kind, parent, start: this.#tokens[from].line, end: this.#tokens[Math.max(from, to)].line, exported, doc: doc ? doc.slice(0, MAX_DOC) : null });
    this.#ranges.push([from, to]);
    return this.#symbols.length - 1;
  }

  /** The names a symbol uses. A class's own range leaves out its members, which report their own names. */
  #references(from: number, to: number, index: number): Reference[] {
    const holes = this.#symbols.flatMap((symbol, i) => (symbol.parent === index ? [this.#ranges[i]] : []));
    const own = this.#symbols[index].name;
    const out: Reference[] = [];
    for (let q = from; q <= to; q++) {
      const hole = holes.find(([a, b]) => q >= a && q <= b);
      if (hole) {
        q = hole[1];
        continue;
      }
      const t = this.#tokens[q];
      if (t.kind !== "name" || KEYWORDS.has(t.text) || t.text.startsWith("@")) continue;
      const prev = this.#text(q - 1);
      const member = (prev === "." || prev === "?.") && this.#text(q - 2) === "this";
      if ((prev === "." || prev === "?.") && !member) continue;
      if (!member && t.text === own && q <= from + 4) continue;
      if (!member && t.text.startsWith("#")) continue;
      const next = this.#text(q + 1);
      if (next === ":" && (prev === "{" || prev === ",") && !member) continue;
      const call = next === "(" || ((prev === "<" || prev === "</") && /^[A-Z]/.test(t.text));
      out.push({ name: t.text, member, call, construct: prev === "new", line: t.line });
    }
    return out;
  }
}
