import { describe, expect, it } from 'vitest';
import {
  ActionRequirement,
  DocumentLinkRequirement,
  EffectiveLocationPolicy,
  NoteEntryRequirement,
} from '../../../../GeneratedClient';
import {
  buildActionDefinitionGridRows,
  keepUnchangedActionDefinitionRows,
  sameActionDefinitionRowIds,
} from './actionDefinitionsDataGrid';
import { getRequirementUsage } from './policyReferences';
import { clonePolicyWithActionDefinition } from './policyUtils';

const action = (instructions?: string) =>
  new ActionRequirement({
    documentLink: DocumentLinkRequirement.None,
    noteEntry: NoteEntryRequirement.None,
    instructions,
  });

const policyWith = (actionDefinitions: Record<string, ActionRequirement>) =>
  ({ actionDefinitions }) as unknown as EffectiveLocationPolicy;

const rowsFor = (policy: EffectiveLocationPolicy) =>
  buildActionDefinitionGridRows(policy, getRequirementUsage(policy));

describe('keepUnchangedActionDefinitionRows', () => {
  const policy = policyWith({ First: action('one'), Second: action('two') });

  it('keeps the rows whose action did not change', () => {
    const previous = rowsFor(policy);
    const edited = clonePolicyWithActionDefinition(
      policy,
      'Second',
      'Second',
      action('changed')
    );

    const [first, second] = keepUnchangedActionDefinitionRows(
      previous,
      rowsFor(edited)
    );

    expect(first).toBe(previous[0]);
    expect(second).not.toBe(previous[1]);
    expect(second.instructions).toBe('changed');
  });

  it('drops removed rows and adds new ones', () => {
    const previous = rowsFor(policy);
    const next = rowsFor(
      policyWith({ Second: policy.actionDefinitions.Second, Third: action() })
    );

    const rows = keepUnchangedActionDefinitionRows(previous, next);

    expect(rows.map((row) => row.id)).toEqual(['Second', 'Third']);
    expect(rows[0]).toBe(previous[1]);
  });
});

describe('sameActionDefinitionRowIds', () => {
  const rows = rowsFor(policyWith({ First: action(), Second: action() }));

  it('matches rows with the same ids in the same order', () => {
    expect(
      sameActionDefinitionRowIds(
        rows,
        rowsFor(policyWith({ First: action('x'), Second: action() }))
      )
    ).toBe(true);
  });

  it('tells added, removed or reordered rows apart', () => {
    expect(sameActionDefinitionRowIds(rows, rows.slice(1))).toBe(false);
    expect(sameActionDefinitionRowIds(rows, [...rows].reverse())).toBe(false);
  });
});
