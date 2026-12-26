/**
 * The unit-test stand-in of `virtual:openvaa/api-extension`: an empty, frozen endpoint registry with no prototype.
 */
export const endpoints: Record<string, never> = Object.freeze(Object.create(null));
