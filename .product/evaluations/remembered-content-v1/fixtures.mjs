const createdAt = "2026-01-01T00:00:00.000Z";

function version(id, content, label = "Original") {
  return { id: "v1", promptId: id, label, content, changelog: "Synthetic fixture", createdAt, createdBy: "local user", isDefault: true };
}

function prompt(id, title, content, extra = {}) {
  return {
    id, title, command: `/${id}`, aliases: [], tags: [], description: "",
    defaultVersionId: "v1", versions: [version(id, content)], variants: [],
    variables: {}, createdAt, updatedAt: createdAt, usageCount: 0, ...extra
  };
}

export function makeLibrary(size, minimumCharacters = 4096) {
  const fixtures = [
    prompt("paper", "Read a paper", "Find counterarguments and limitations."),
    prompt("review", "Review code", "Identify assumptions and hidden dependencies.", { aliases: ["/inspect"], tags: ["engineering"] }),
    prompt("notes", "Action items", "Separate decisions from open questions."),
    prompt("experiment", "Test proposal", "State the smallest disconfirming experiment."),
    prompt("release", "Release brief", "Prioritize irreversible\nrollout\t risks."),
    prompt("duplicate-a", "Briefing A", "Use the shared briefing checklist."),
    prompt("duplicate-b", "Briefing B", "Use the shared briefing checklist."),
    prompt("risk-title", "Risk review", "Independent metadata control."),
    prompt("risk-body", "Launch checklist", "Run a risk review before the change."),
    prompt("archive", "Archive control", "Current neutral instruction.", {
      body: "stale violet instruction",
      versions: [
        { ...version("archive", "archived cobalt instruction", "Historical"), isDefault: false },
        { ...version("archive", "Current neutral instruction.", "Current"), id: "v2" }
      ],
      defaultVersionId: "v2",
      variants: [{ id: "brief", promptId: "archive", name: "Brief", suffix: "brief", content: "variant amber instruction", createdAt, updatedAt: createdAt }]
    }),
    prompt("fallback", "Fallback control", "Use the fallback silver instruction.", { defaultVersionId: "missing" }),
    prompt("popular", "Unrelated favourite", "A favourite cannot make an absent phrase match.", {
      favorite: true, usageCount: 50, useCount: 50, lastUsedAt: "2026-01-01T00:00:00.000Z",
      hostUseStats: { "example.test": { useCount: 20 } }
    })
  ];
  const filler = Array.from({ length: Math.max(0, size - fixtures.length) }, (_, index) => {
    const id = `synthetic-${String(index).padStart(5, "0")}`;
    return prompt(id, `Synthetic prompt ${index}`, "Return clear next steps. " +
      `Evidence item ${index}: record the observation, explain the decision, and preserve the local source. `.repeat(50));
  });
  return [...fixtures, ...filler].slice(0, size).map((item) => ({
    ...item,
    versions: item.versions.map((entry) => ({
      ...entry,
      content: entry.content.padEnd(minimumCharacters, " Routine evidence context.")
    }))
  }));
}

export function effectiveContent(prompt) {
  return (prompt.versions.find((entry) => entry.id === prompt.defaultVersionId) ?? prompt.versions[0])?.content ?? "";
}

export function normalizeContent(value) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

export function referenceContentMatches(prompts, query) {
  const normalized = normalizeContent(query);
  if (query.trim().startsWith("/") || normalized.split(" ").length < 2) return [];
  return prompts.filter((prompt) => normalizeContent(effectiveContent(prompt)).includes(normalized)).map((prompt) => prompt.id);
}
