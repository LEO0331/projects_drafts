// Local deterministic stand-in for the historical axios example.
jest.mock('axios', () => ({
  get: jest.fn(() => Promise.resolve({ data: { title: 'delectus aut autem' } }))
}), { virtual: true });
const fn = require('../fn');

// Intentionally failing demonstrations. Only run with npm run test:examples.
test('incorrect addition expectation', () => expect(fn.add(5, 5)).toBe(11));
test('reference equality is not deep equality', () => expect(fn.createUser()).toBe({ name: '小明' }));
test('invalid email wrongly expected to match', () => {
  expect('gres@gmail').toMatch(/^\w+((-\w+)|(\.\w+))*@[A-Za-z0-9]+((\.|-)[A-Za-z0-9]+)*\.[A-Za-z]+$/);
});
test('missing Promise return or await', () => {
  let data = {};
  fn.fetchData(1).then(res => { data = res; });
  expect(data.title).toEqual('delectus aut autem');
});
test('nonexistent response property', async () => {
  expect.assertions(1);
  const data = await fn.fetchData(1);
  expect(data.title1).toBeDefined();
});
