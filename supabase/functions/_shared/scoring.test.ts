// Run with: deno test supabase/functions/_shared/scoring.test.ts
import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { computeTraitScores, type BlockResponse, type StatementMeta } from './scoring.ts';

const TRAIT_DECISIVENESS = 'trait-decisiveness';
const TRAIT_ASSERTIVENESS = 'trait-assertiveness';
const TRAIT_CAUTION = 'trait-caution';
const TRAIT_TRUST = 'trait-trust';

// Mirrors the four statements shown in the reference screenshot for
// "Question 5" of the Assistant Manager test.
const block1: StatementMeta[] = [
  { id: 's1', blockId: 'b1', traitId: TRAIT_DECISIVENESS, direction: 1 },
  { id: 's2', blockId: 'b1', traitId: TRAIT_ASSERTIVENESS, direction: -1 },
  { id: 's3', blockId: 'b1', traitId: TRAIT_CAUTION, direction: 1 },
  { id: 's4', blockId: 'b1', traitId: TRAIT_TRUST, direction: -1 },
];

Deno.test('most credits its trait by +direction, least by -direction', () => {
  const responses: BlockResponse[] = [
    { blockId: 'b1', mostStatementId: 's1', leastStatementId: 's4' },
  ];

  const scores = computeTraitScores(block1, responses);
  const byTrait = Object.fromEntries(scores.map((s) => [s.traitId, s]));

  // s1: most, direction +1 -> +1
  assertEquals(byTrait[TRAIT_DECISIVENESS].rawScore, 1);
  // s4: least, direction -1 -> -(-1) = +1
  assertEquals(byTrait[TRAIT_TRUST].rawScore, 1);
  // untouched traits still appear (appearance-only, no score movement)
  assertEquals(byTrait[TRAIT_ASSERTIVENESS].rawScore, 0);
  assertEquals(byTrait[TRAIT_CAUTION].rawScore, 0);

  // every trait in the block was "seen" once
  for (const trait of Object.values(byTrait)) {
    assertEquals(trait.appearances, 1);
  }
});

Deno.test('negatively-worded statement picked as most subtracts from its trait', () => {
  const responses: BlockResponse[] = [
    { blockId: 'b1', mostStatementId: 's2', leastStatementId: 's3' },
  ];

  const scores = computeTraitScores(block1, responses);
  const byTrait = Object.fromEntries(scores.map((s) => [s.traitId, s]));

  // s2: most, direction -1 -> -1
  assertEquals(byTrait[TRAIT_ASSERTIVENESS].rawScore, -1);
  // s3: least, direction +1 -> -1
  assertEquals(byTrait[TRAIT_CAUTION].rawScore, -1);
});

Deno.test('accumulates across multiple blocks and tracks appearances independently', () => {
  const block2: StatementMeta[] = [
    { id: 's5', blockId: 'b2', traitId: TRAIT_DECISIVENESS, direction: -1 },
    { id: 's6', blockId: 'b2', traitId: TRAIT_ASSERTIVENESS, direction: 1 },
    { id: 's7', blockId: 'b2', traitId: TRAIT_CAUTION, direction: 1 },
    { id: 's8', blockId: 'b2', traitId: TRAIT_TRUST, direction: 1 },
  ];

  const responses: BlockResponse[] = [
    { blockId: 'b1', mostStatementId: 's1', leastStatementId: 's4' },
    { blockId: 'b2', mostStatementId: 's6', leastStatementId: 's5' },
  ];

  const scores = computeTraitScores([...block1, ...block2], responses);
  const byTrait = Object.fromEntries(scores.map((s) => [s.traitId, s]));

  // Decisiveness: +1 (s1 most, block1) and -(-1)=+1 (s5 least, block2) = 2
  assertEquals(byTrait[TRAIT_DECISIVENESS].rawScore, 2);
  assertEquals(byTrait[TRAIT_DECISIVENESS].appearances, 2);
  // Assertiveness: only touched in block2 as most, direction +1 -> +1
  assertEquals(byTrait[TRAIT_ASSERTIVENESS].rawScore, 1);
  assertEquals(byTrait[TRAIT_ASSERTIVENESS].appearances, 2);
});

Deno.test('rejects picking the same statement as both most and least', () => {
  assertThrows(
    () => computeTraitScores(block1, [{ blockId: 'b1', mostStatementId: 's1', leastStatementId: 's1' }]),
    Error,
    "'most' and 'least' must be different",
  );
});

Deno.test('rejects a response referencing a statement outside its block', () => {
  assertThrows(
    () => computeTraitScores(block1, [{ blockId: 'b1', mostStatementId: 's1', leastStatementId: 'not-in-block' }]),
    Error,
    'outside that block',
  );
});

Deno.test('empty responses yields no scores', () => {
  const scores = computeTraitScores(block1, []);
  assertEquals(scores.length, 0);
});
