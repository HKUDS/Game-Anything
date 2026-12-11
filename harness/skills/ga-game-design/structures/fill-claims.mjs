const normalize = (value) => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';

// The expected text is reviewed independently of the candidate. Matching it
// preserves qualifiers and comparators that a keyword check could miss.
export function fillClaimProblems(example, knowledge) {
  const problems = [];
  for (const [id, { claim }] of Object.entries(example.slots)) {
    const rule = knowledge.rules?.find((entry) => entry.id === id);
    const binding = knowledge.slots?.[id] ?? rule;
    const statement = rule?.statement === undefined ? binding?.claim : rule.statement;
    if (!rule || !normalize(claim) || normalize(statement) !== normalize(claim) ||
        (binding?.claim !== undefined && normalize(binding.claim) !== normalize(claim))) {
      problems.push(`${id}: knowledge statement disagrees with the reviewed claim for "${example.topic}"`);
    }
  }
  return problems;
}

export function reviewedExample(structure, knowledge) {
  return structure.examples.find(({ topic }) => normalize(topic) === normalize(knowledge?.topic));
}
