const stamp = "2026-01-01T00:00:00.000Z";

export function makeLibrary(size, minimumCharacters = 4096) {
  return Array.from({ length: size }, (_, index) => {
    const id = "synthetic-" + String(index).padStart(5, "0");
    const title = "Synthetic prompt " + String(index).padStart(5, "0") +
      (index % 13 === 0 ? " — review context with a longer descriptive title" : "");
    const content = ("Saved synthetic record " + index + ".\n").padEnd(minimumCharacters, " Evidence, decisions and follow-up context.");
    return {
      id, title, command: "/" + id, aliases: [], tags: [], description: "",
      defaultVersionId: "v1",
      versions: [{
        id: "v1", promptId: id, label: "Original", content,
        changelog: "Synthetic fixture", createdAt: stamp,
        createdBy: "local user", isDefault: true
      }],
      variants: [], variables: {}, body: content, createdAt: stamp, updatedAt: stamp,
      usageCount: 0
    };
  });
}
