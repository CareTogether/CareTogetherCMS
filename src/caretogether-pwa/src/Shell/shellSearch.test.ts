import { describe, expect, it } from 'vitest';
import {
  filterAndRankShellSearchResults,
  findShellSearchHighlightRange,
  normalizeShellSearchText,
} from './shellSearch';

function result(
  id: string,
  firstName: string,
  lastName: string,
  otherNames: string[],
  searchText: string
) {
  return {
    id,
    normalizedPrimaryContactFirstName: firstName,
    normalizedPrimaryContactLastName: lastName,
    normalizedPrimaryContactName: `${firstName} ${lastName}`,
    normalizedOtherNameTexts: otherNames,
    normalizedSearchText: searchText,
    phones: [],
  };
}

describe('normalizeShellSearchText', () => {
  it('normalizes repeated whitespace when matching full names', () => {
    expect(normalizeShellSearchText('Alex  Smith')).toBe(
      normalizeShellSearchText('Alex Smith')
    );
  });
});

describe('findShellSearchHighlightRange', () => {
  it('finds a case-insensitive text range to highlight', () => {
    expect(findShellSearchHighlightRange('Ashley Johnson', 'John')).toEqual({
      start: 7,
      end: 11,
    });
  });

  it('finds a digit range across formatted phone punctuation', () => {
    expect(
      findShellSearchHighlightRange('(555) 304-8087', '555304', '5553048087')
    ).toEqual({ start: 1, end: 9 });
  });
});

describe('filterAndRankShellSearchResults', () => {
  it('ranks primary-contact matches before household and address matches', () => {
    const addressMatch = result('address', 'kate', 'miller', [], 'johnstown');
    const householdMatch = result(
      'household',
      'dana',
      'lee',
      ['john lee'],
      'springfield'
    );
    const primaryMatch = result('primary', 'john', 'carter', [], 'riverton');

    expect(
      filterAndRankShellSearchResults(
        [addressMatch, householdMatch, primaryMatch],
        'John',
        100
      )
    ).toEqual([primaryMatch, householdMatch, addressMatch]);
  });

  it('ranks primary-contact first-name matches before last-name matches', () => {
    const lastNameMatch = result('last', 'ashley', 'johnson', [], '');
    const firstNameMatch = result('first', 'john', 'carter', [], '');

    expect(
      filterAndRankShellSearchResults(
        [lastNameMatch, firstNameMatch],
        'John',
        100
      )
    ).toEqual([firstNameMatch, lastNameMatch]);
  });

  it('preserves source order within each priority group', () => {
    const firstAddress = result('a1', 'kate', 'miller', [], 'johnstown');
    const secondAddress = result('a2', 'tom', 'baker', [], 'johnstown');
    const firstName = result('n1', 'dana', 'lee', ['john lee'], 'springfield');
    const secondName = result(
      'n2',
      'carla',
      'gray',
      ['dominic johnson'],
      'fairview'
    );

    expect(
      filterAndRankShellSearchResults(
        [firstAddress, firstName, secondAddress, secondName],
        'John',
        100
      )
    ).toEqual([firstName, secondName, firstAddress, secondAddress]);
  });
});
