/**
 * The userland `punycode` package, imported by its file path so that server-side code does not resolve Node's deprecated built-in `punycode`. The package ships no types; only the function the frontend uses is declared.
 */
declare module 'punycode/punycode.js' {
  const punycode: {
    /** Convert a Punycode-encoded domain name or label to Unicode, leaving any part that is not Punycode as it is. */
    toUnicode(input: string): string;
  };
  export default punycode;
}
