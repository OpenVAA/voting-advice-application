export const minPasswordLength = 8;
/** Number of character repetitions not allowed */
const repetitionLimit = 4;

/** The shortest word the context-word rule looks for: a shorter one would refuse too many ordinary passwords. */
const minContextWordLength = 4;
/** Words about this product that a password must not contain, whatever the deployment is called. */
export const productContextWords = ['openvaa', 'vaalikone', 'valkompass', 'valgkompas'];

/**
 * Checks if the given password contains one of the context words, compared without case.
 *
 * @param password - The password to check.
 * @param contextWords - Names and phrases of the deployment; each is split into its words, and words shorter than four characters are not looked for.
 * @returns `true` if the password contains such a word, `false` otherwise.
 */
function containsContextWord(password: string, contextWords: ReadonlyArray<string>): boolean {
  const lower = password.toLowerCase();
  return [...productContextWords, ...contextWords]
    .flatMap((phrase) => phrase.toLowerCase().split(/[^\p{L}\p{N}]+/u))
    .some((word) => word.length >= minContextWordLength && lower.includes(word));
}

export interface ValidationDetail {
  /** True if requirement is valid. Otherwise false */
  status: boolean;
  /** Message displayed to the user */
  message: string;
  /** Negative requirement, ie. something that is not allowed in the password */
  negative?: boolean;
  /** The requirement must be met for the password to be valid. A requirement that is not enforced only counts towards the password's strength, or warns */
  enforced: boolean;
}

export interface PasswordValidation {
  /** The whole password is valid */
  status: boolean;
  /** Details for each requirement */
  details: Record<string, ValidationDetail>;
}

/**
 * Checks if the given password repeats one character `repetitionLimit` times in a row.
 *
 * @param password - The password to check.
 * @returns `true` if the password contains such a repetition, `false` otherwise.
 */
function checkRepetition(password: string): boolean {
  for (let i = 0; i <= password.length - repetitionLimit; i++) {
    const substring = password.slice(i, i + repetitionLimit);
    if (new Set(substring).size === 1) {
      return true;
    }
  }
  return false;
}

function isLetter(character: string): boolean {
  // Character is a letter if it is not the same when converted to upper or lower case
  return character.toLowerCase() !== character.toUpperCase();
}

/**
 * Checks if the given password contains a character that satisfies the given condition.
 *
 * @param password - The password to check.
 * @param condition - The condition to check for each character.
 * @returns `true` if the password contains a character that satisfies the condition, `false` otherwise.
 */
function containsCharacter(password: string, condition: (char: string) => boolean): boolean {
  return password.split('').some(condition);
}

/**
 * Validates the given password and username according to the defined rules. Only the length and the absence of the username and of the context words are enforced. The four character classes are shown and count towards the password's strength, but none is required, so the suggestions browsers and password managers make, passphrases among them, are accepted.
 *
 * @param password - The password to validate.
 * @param username - The username the password must not contain.
 * @param contextWords - Names of the deployment the password must not contain.
 * @returns The validation details for each rule.
 */
function passwordValidation(
  password: string,
  username: string,
  contextWords: ReadonlyArray<string>
): Record<string, ValidationDetail> {
  // Construct the validation object with all requirements
  const result: Record<string, ValidationDetail> = {
    length: {
      status: password.length >= minPasswordLength,
      message: 'contestantApp.register.passwordValidation.length',
      enforced: true
    },
    uppercase: {
      status: containsCharacter(password, (char) => isLetter(char) && char === char.toUpperCase()),
      message: 'contestantApp.register.passwordValidation.uppercase',
      enforced: false
    },
    lowercase: {
      status: containsCharacter(password, (char) => isLetter(char) && char === char.toLowerCase()),
      message: 'contestantApp.register.passwordValidation.lowercase',
      enforced: false
    },
    number: {
      status: containsCharacter(password, (char) => /[0-9]/.test(char)),
      message: 'contestantApp.register.passwordValidation.number',
      enforced: false
    },
    symbol: {
      status: containsCharacter(password, (char) => !isLetter(char) && !/[0-9]/.test(char)),
      message: 'contestantApp.register.passwordValidation.symbol',
      enforced: false
    },
    username: {
      status: username === '' || !password.toLowerCase().includes(username.toLowerCase()),
      message: 'contestantApp.register.passwordValidation.username',
      negative: true,
      enforced: true
    },
    contextWord: {
      status: !containsContextWord(password, contextWords),
      message: 'contestantApp.register.passwordValidation.contextWord',
      negative: true,
      enforced: true
    },
    repetition: {
      status: !checkRepetition(password),
      message: 'contestantApp.register.passwordValidation.repetition',
      negative: true,
      enforced: false
    }
  };

  return result;
}

/**
 * Checks if all enforced requirements are met in the given validation object.
 *
 * @param validation - The validation object to check.
 * @returns `true` if all enforced requirements are met, `false` otherwise.
 */
function isValid(validation: Record<string, ValidationDetail>): boolean {
  return Object.values(validation)
    .filter((rule) => rule.enforced)
    .every((rule) => rule.status);
}

/**
 * Validates the given password and username and returns a PasswordValidation object.
 * The PasswordValidation object contains the validation status and details for each requirement.
 *
 * These rules run only in the browser. The server-side enforcement is Supabase Auth's own password policy (`minimum_password_length` and `password_requirements` under `[auth]` in `apps/supabase/supabase/config.toml`, or the hosted project's Auth settings).
 *
 * @param password - The password to validate.
 * @param username - The username the password must not contain. Default: `''`
 * @param contextWords - Names of the deployment, such as the application's name, that the password must not contain beside `productContextWords`. Default: none
 * @returns The validation status and the details for each requirement.
 */
export function validatePasswordDetails(
  password: string,
  username = '',
  contextWords: ReadonlyArray<string> = []
): PasswordValidation {
  const validation = passwordValidation(password, username, contextWords);
  return {
    status: isValid(validation),
    details: validation
  };
}
