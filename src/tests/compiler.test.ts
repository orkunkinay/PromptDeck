import { describe, expect, it } from "vitest";
import { compilePrompt, ensureVariableDefinitions, extractVariables } from "../shared/promptCompiler/compiler";

describe("prompt compiler", () => {
  it("extracts unique variables", () => {
    expect(extractVariables("Hello {{tone}} {{paper_text}} {{tone}}")).toEqual(["tone", "paper_text"]);
  });

  it("compiles without trimming meaningful whitespace", () => {
    const result = compilePrompt({
      content: "A\n\n{{value}}\n  end",
      values: { value: "B  " },
      definitions: { value: { name: "value", required: true } }
    });
    expect(result.compiled).toBe("A\n\nB  \n  end");
    expect(result.missingRequired).toEqual([]);
  });

  it("reports missing required variables and unused values", () => {
    const result = compilePrompt({
      content: "{{paper_text}} {{tone}}",
      values: { tone: "formal", unused: "x" },
      definitions: ensureVariableDefinitions("{{paper_text}} {{tone}}")
    });
    expect(result.missingRequired).toEqual(["paper_text"]);
    expect(result.unusedValues).toEqual(["unused"]);
  });

  it.each(["constructor", "toString", "__proto__"])("treats %s as an ordinary variable name", (name) => {
    const content = `Value {{${name}}}`;
    const definitions = ensureVariableDefinitions(content);
    expect(Object.keys(definitions)).toEqual([name]);
    expect(JSON.parse(JSON.stringify(definitions))[name]).toEqual({
      name,
      required: true,
      inputKind: "text"
    });
    expect(compilePrompt({ content, definitions }).missingRequired).toEqual([name]);
    const values = JSON.parse(`{"${name}":"provided"}`);
    expect(compilePrompt({ content, values, definitions }).compiled).toBe("Value provided");
  });

  it("ignores inherited values and variable definitions", () => {
    const content = "Value {{subject}}";
    const inheritedDefinitions = Object.create({ subject: { name: "subject", required: false, defaultValue: "inherited default" } });
    const definitions = ensureVariableDefinitions(content, inheritedDefinitions);
    expect(definitions.subject.required).toBe(true);
    const result = compilePrompt({
      content,
      values: Object.create({ subject: "inherited value" }),
      definitions: inheritedDefinitions
    });
    expect(result.compiled).toBe(content);
    expect(result.missingRequired).toEqual(["subject"]);
  });
});
