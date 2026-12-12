// Local deterministic stand-in for the historical axios example.
jest.mock('axios', () => ({
  get: jest.fn(() => Promise.resolve({ data: { title: 'delectus aut autem' } }))
}), { virtual: true });
const fn = require('./fn');

test('addition', () => expect(fn.add(5, 5)).toBe(10));
test('deep object equality', () => expect(fn.createUser()).toEqual({ name: '小明' }));
test('change', () => expect(fn.makeChange(200, 127)).toBe(73));
test('less than', () => expect(1000 + 900).toBeLessThan(2000));
test('less than or equal', () => expect(1000 + 1000).toBeLessThanOrEqual(2000));
const email = /^\w+((-\w+)|(\.\w+))*@[A-Za-z0-9]+((\.|-)[A-Za-z0-9]+)*\.[A-Za-z]+$/;
test('valid and invalid email', () => {
  expect('gres@gmail.com').toMatch(email);
  expect('gres@gmail').not.toMatch(email);
});
test('array membership', () => expect(['Bob', 'Someone', 'Casper']).toContain('Casper'));
test('null', () => expect(fn.isNull()).toBeNull());
test('undefined', () => expect(fn.isUndefined()).toBeUndefined());
test.each([0, null, undefined])('falsy %s', value => expect(fn.checkValue(value)).toBeFalsy());
test('truthy', () => expect(fn.checkValue(1)).toBeTruthy());
test('return the Promise', () => {
  expect.assertions(1);
  return fn.fetchData(1).then(data => expect(data.title).toBe('delectus aut autem'));
});
test('await the Promise', async () => {
  expect.assertions(1);
  const data = await fn.fetchData(1);
  expect(data.title).toBe('delectus aut autem');
});
test('handle rejected HTTP request explicitly', async () => {
  require('axios').get.mockRejectedValueOnce(new Error('offline'));
  await expect(fn.fetchData(1)).resolves.toBe('error');
});
