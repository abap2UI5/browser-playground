// One HTTP GET for the build and the checks, asked again when it was the line
// and not the answer that failed.
//
// Every step that reads another repository over raw.githubusercontent.com is a
// gate somewhere: a catalogue that did not arrive keeps pages.yml from
// publishing, a search engine that could not be compared fails the lint job.
// One dropped connection or one 503 in the seconds between two fine answers
// was enough for either. So a network error, a timeout, a 429 and a 5xx are
// asked again; a 404 is an answer and is thrown at once.

const again = (status) => status === 429 || status >= 500;

/**
 * The body of `url` as text, or an Error saying why there is none.
 * @param {string} url
 * @param {{ timeout?: number, attempts?: number, wait?: number, fetchFn?: typeof fetch }} [options]
 *   `wait` is the pause before the second attempt, doubled before the third.
 */
export async function fetchText(url, { timeout = 30_000, attempts = 3, wait = 2000, fetchFn = globalThis.fetch } = {}) {
  for (let attempt = 1; ; attempt++) {
    let final = false;
    try {
      const response = await fetchFn(url, { signal: AbortSignal.timeout(timeout) });
      if (response.ok) return await response.text();
      final = !again(response.status);
      throw new Error(`HTTP ${response.status} for ${url}`);
    } catch (err) {
      if (final || attempt >= attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, wait * 2 ** (attempt - 1)));
    }
  }
}
