import type { Outcome, Problem } from "./contract/common.ts";
import { refsErrorMessage, type RefsErrorCode } from "./contract/errors.ts";

export function raise(code: RefsErrorCode, description: string): never {
  throw new Error(refsErrorMessage(code, description));
}

export function ok(): Outcome;
export function ok<T>(value: T): Outcome<T>;
export function ok<T>(value?: T): Outcome<T | undefined> {
  return { ok: true, value };
}

export function problem(code: Problem["code"], message: string, field?: string): { ok: false; problem: Problem } {
  return { ok: false, problem: field ? { code, message, field } : { code, message } };
}

export function invalid(message: string, field?: string): { ok: false; problem: Problem } {
  return problem("invalid", message, field);
}
