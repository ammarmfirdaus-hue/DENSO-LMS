// Splits bulk student input by newline, comma, or semicolon while tracking 1-based line numbers.
export function parseTargetStudentEntries(text) {
  const rawLines = String(text || '').split(/\r?\n/);
  const entries = [];
  rawLines.forEach((rawLine, lineIdx) => {
    rawLine.split(/[,;]+/).forEach((part) => {
      const value = part.trim();
      if (value) entries.push({ lineNumber: lineIdx + 1, value });
    });
  });
  return entries;
}

// Matches pasted NPK or full/partial names against loaded active student records without duplicates.
export function resolveTargetStudentMatches(bulkText, students, studentLookup) {
  const entries = parseTargetStudentEntries(bulkText);
  const seenNpks = new Set();
  const validStudents = [];
  const invalidEntries = [];
  const duplicateEntries = [];

  entries.forEach((entry) => {
    const key = entry.value.toLowerCase();
    const exact = studentLookup.byNpk.get(key) || studentLookup.byName.get(key);
    const matches = exact
      ? [exact]
      : students.filter((student) =>
          String(student.fullname || '')
            .trim()
            .toLowerCase()
            .includes(key)
        );
    if (!matches.length) {
      invalidEntries.push(entry);
      return;
    }
    matches.forEach((student) => {
      if (seenNpks.has(student.npk)) {
        duplicateEntries.push({ ...entry, student });
        return;
      }
      seenNpks.add(student.npk);
      validStudents.push({ ...entry, student });
    });
  });

  return {
    totalEntries: entries.length,
    entries,
    validStudents,
    validNpks: validStudents.map((item) => item.student.npk),
    invalidEntries,
    duplicateEntries,
  };
}
