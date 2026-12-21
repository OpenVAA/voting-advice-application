/**
 * The k6 scenarios of a voter load run of several journeys, the multi-project scenario, built by `voter-journey.js` and tested in Node. It imports nothing, so the one file runs unchanged in Node and in k6.
 *
 * Each step's rate is shared among the journeys by weight: a journey runs rate x weight / (the sum of the weights) journeys per minute. Each journey has one `constant-arrival-rate` scenario per step, `step_<i>_journey_<n>`, so that k6, which tags a dropped iteration with its scenario alone, counts the drops of every step on their own. Every scenario is tagged with its step and its journey's host, so each request carries both.
 */

/** The greatest common divisor of two positive whole numbers. */
function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * The rate of each journey at each step, in journeys per minute: the step's rate times the journey's weight over the sum of the weights.
 *
 * @param {Array<number>} steps - The step rates, in journeys per minute.
 * @param {Array<number>} weights - One positive whole number per journey.
 * @returns {Array<Array<number>>} One list of rates per journey, one rate per step.
 */
export function journeyRates(steps, weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => steps.map((rate) => (rate * weight) / total));
}

/**
 * The number of minutes a journey's arrival rates are counted over, so that every one of them is a whole number: k6 takes a whole rate per time unit.
 *
 * @param {Array<number>} steps - The step rates.
 * @param {number} weight - The journey's weight.
 * @param {number} total - The sum of the weights.
 * @returns {number}
 */
function minutesPerUnit(steps, weight, total) {
  const stepDivisor = steps.reduce((divisor, rate) => gcd(divisor, rate));
  return total / gcd(total, weight * stepDivisor);
}

/**
 * Enough virtual users for a journey's rate: the journeys that start in one minute, times a journey's request count at an assumed second each, doubled, so a slower answer does not leave the executor short of users.
 *
 * @param {number} ratePerMinute - The journey's arrival rate.
 * @param {number} requestCount - The requests of one journey.
 * @param {number} pageCount - The page requests of one journey, each of which may be followed by a relay post.
 * @returns {{ preAllocatedVUs: number, maxVUs: number }}
 */
export function vusForJourney(ratePerMinute, requestCount, pageCount) {
  const perJourneySeconds = requestCount + pageCount;
  const preAllocated = Math.max(2, Math.ceil(((ratePerMinute * perJourneySeconds) / 60) * 2));
  return { preAllocatedVUs: preAllocated, maxVUs: preAllocated * 4 };
}

/**
 * The scenarios of several journeys, the thresholds that go with them and each host's rate per step.
 *
 * The thresholds are a dropped-iteration bound per scenario, which fails its step as the single-journey run's does, and, per host and step, a page p95 under `observedP95Ms` and an error rate of at most 1: bounds no step reaches, which make k6 keep those sub-metrics in the summary for the per-host lines without failing anything.
 *
 * @param {{ steps: Array<number>, stepSeconds: number, observedP95Ms: number, journeys: Array<{ host: string, weight: number, requestCount: number, pageCount: number }> }} input
 * @returns {{ scenarios: Record<string, Record<string, any>>, thresholds: Record<string, Array<string>>, hosts: Array<{ host: string, rates: Array<number> }> }}
 */
export function multiJourneyScenarios({ steps, stepSeconds, observedP95Ms, journeys }) {
  const weights = journeys.map((journey) => journey.weight);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const rates = journeyRates(steps, weights);
  const units = journeys.map((journey) => minutesPerUnit(steps, journey.weight, total));
  const scenarios = {};
  const thresholds = {};
  const hosts = [];
  steps.forEach((_rate, index) => {
    const step = index + 1;
    journeys.forEach((journey, journeyIndex) => {
      const name = `step_${step}_journey_${journeyIndex + 1}`;
      const perMinute = rates[journeyIndex][index];
      scenarios[name] = {
        executor: 'constant-arrival-rate',
        rate: Math.round(perMinute * units[journeyIndex]),
        timeUnit: `${units[journeyIndex]}m`,
        duration: `${stepSeconds}s`,
        startTime: `${index * stepSeconds}s`,
        gracefulStop: '10s',
        tags: { step: String(step), host: journey.host },
        env: { JOURNEY_INDEX: String(journeyIndex) },
        ...vusForJourney(perMinute, journey.requestCount, journey.pageCount)
      };
      thresholds[`dropped_iterations{scenario:${name}}`] = ['count<1'];
    });
  });
  journeys.forEach((journey, journeyIndex) => {
    let entry = hosts.find((known) => known.host === journey.host);
    if (entry === undefined) {
      entry = { host: journey.host, rates: steps.map(() => 0) };
      hosts.push(entry);
    }
    entry.rates = entry.rates.map((rate, index) => rate + rates[journeyIndex][index]);
  });
  for (const { host } of hosts) {
    steps.forEach((_rate, index) => {
      const step = index + 1;
      thresholds[`http_req_duration{kind:page,step:${step},host:${host}}`] = [`p(95)<${observedP95Ms}`];
      thresholds[`http_req_failed{step:${step},host:${host}}`] = ['rate<=1'];
    });
  }
  return { scenarios, thresholds, hosts };
}
