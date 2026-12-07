export function shellUserInitials(name?: string) {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const initialWords = words.filter(
    (_, index) => index === 0 || index === words.length - 1
  );

  return initialWords
    .map((word) => Array.from(word).slice(0, 1).join('').toLocaleUpperCase())
    .join('');
}

function splitRoleWords(role: string) {
  return role
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
}

function sentenceCaseWord(word: string, index: number) {
  const isAcronym = word.length > 1 && word === word.toUpperCase();
  if (isAcronym) return word;

  const lowerCaseWord = word.toLocaleLowerCase();
  if (index > 0) return lowerCaseWord;

  return lowerCaseWord.charAt(0).toLocaleUpperCase() + lowerCaseWord.slice(1);
}

/** "OrganizationAdministrator" → "Organization administrator". */
export function readableRoleName(role: string) {
  return splitRoleWords(role).map(sentenceCaseWord).join(' ');
}

export function shellUserRoleNames(roles?: readonly string[]) {
  return (roles ?? []).map(readableRoleName).filter(Boolean);
}

/** The first readable role, plus " +N" when the user has more roles. */
export function shellUserRoleLabel(roles?: readonly string[]) {
  const [firstRole, ...otherRoles] = shellUserRoleNames(roles);
  if (!firstRole) return '';
  if (otherRoles.length === 0) return firstRole;

  return `${firstRole} +${otherRoles.length}`;
}

/** The full readable role list, only when the label hides some roles. */
export function shellUserRoleTooltip(roles?: readonly string[]) {
  const roleNames = shellUserRoleNames(roles);
  return roleNames.length > 1 ? roleNames.join(', ') : '';
}
