// Ipsative forced-choice scoring for "Most/Least" personality-style
// assessments (e.g. OPQ-style blocks of 4 statements per question).
//
// Each statement in a block measures exactly one trait and carries a
// `direction`: +1 if endorsing the statement indicates a *high* level of
// the trait, -1 if the statement is worded so that endorsing it indicates
// a *low* level of the trait. For every answered block:
//   - the statement picked "most like me" credits its trait by `direction`
//   - the statement picked "least like me" is the inverse endorsement, so
//     it credits its trait by `-direction`
//
// This is a relative (ipsative) measure: raw scores only rank traits
// against each other *for one candidate*, they are not directly comparable
// across candidates without a normative conversion (e.g. sten scores
// against a reference population), because how often a trait even shows
// up depends on how the template was built. `appearances` tracks that
// denominator so raw scores can be normalized later if needed.

export interface StatementMeta {
  id: string;
  blockId: string;
  traitId: string;
  direction: 1 | -1;
}

export interface BlockResponse {
  blockId: string;
  mostStatementId: string;
  leastStatementId: string;
}

export interface TraitScore {
  traitId: string;
  rawScore: number;
  appearances: number;
}

export function computeTraitScores(
  statements: StatementMeta[],
  responses: BlockResponse[],
): TraitScore[] {
  const statementsByBlock = new Map<string, StatementMeta[]>();
  for (const statement of statements) {
    const list = statementsByBlock.get(statement.blockId) ?? [];
    list.push(statement);
    statementsByBlock.set(statement.blockId, list);
  }

  const rawScores = new Map<string, number>();
  const appearances = new Map<string, number>();
  const addRawScore = (traitId: string, delta: number) =>
    rawScores.set(traitId, (rawScores.get(traitId) ?? 0) + delta);
  const addAppearance = (traitId: string) =>
    appearances.set(traitId, (appearances.get(traitId) ?? 0) + 1);

  for (const response of responses) {
    const blockStatements = statementsByBlock.get(response.blockId);
    if (!blockStatements || blockStatements.length === 0) {
      throw new Error(`No statements found for block ${response.blockId}`);
    }

    const statementById = new Map(blockStatements.map((s) => [s.id, s]));
    const most = statementById.get(response.mostStatementId);
    const least = statementById.get(response.leastStatementId);

    if (!most || !least) {
      throw new Error(
        `Response for block ${response.blockId} references a statement outside that block`,
      );
    }
    if (most.id === least.id) {
      throw new Error(`Block ${response.blockId}: 'most' and 'least' must be different statements`);
    }

    for (const statement of blockStatements) {
      addAppearance(statement.traitId);
    }

    addRawScore(most.traitId, most.direction);
    addRawScore(least.traitId, -least.direction);
  }

  const traitIds = new Set<string>([...rawScores.keys(), ...appearances.keys()]);

  return [...traitIds].map((traitId) => ({
    traitId,
    rawScore: rawScores.get(traitId) ?? 0,
    appearances: appearances.get(traitId) ?? 0,
  }));
}
