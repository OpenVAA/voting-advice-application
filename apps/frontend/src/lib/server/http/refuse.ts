/**
 * A bare refusal, with no body, for a handle or an endpoint that answers before any page or error page renders.
 * @param status - The status.
 * @returns The response.
 */
export function refuse(status: 400 | 404 | 503): Response {
  return new Response(null, { status });
}
