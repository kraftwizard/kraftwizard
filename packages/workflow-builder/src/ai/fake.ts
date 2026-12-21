import type { ModelAdapter, ModelRequest } from './types';

/** A {@link ModelAdapter} that answers from a script, and the requests it was sent. */
export type FakeModel = ModelAdapter & { requests: ModelRequest[] };

/**
 * A deterministic model for tests, demos and playgrounds: no network, no key.
 * Give it the answers to return in order (objects are sent as JSON), or a
 * function of the request. After the last scripted answer it repeats it.
 */
export function createFakeModel(script: Array<object | string> | ((request: ModelRequest) => object | string)): FakeModel {
  const requests: ModelRequest[] = [];
  const fake = (async (request: ModelRequest) => {
    requests.push(request);
    if (request.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const answer = typeof script === 'function' ? script(request) : script[Math.min(requests.length - 1, script.length - 1)];
    return { text: typeof answer === 'string' ? answer : JSON.stringify(answer), tokens: 0 };
  }) as FakeModel;
  fake.requests = requests;
  return fake;
}
