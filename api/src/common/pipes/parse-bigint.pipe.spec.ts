import { BadRequestException } from '@nestjs/common';
import { ParseBigIntPipe } from './parse-bigint.pipe.js';

describe('ParseBigIntPipe', () => {
  const pipe = new ParseBigIntPipe();

  it.each([
    ['1', '1'],
    ['42', '42'],
    ['00042', '42'],
    ['9223372036854775807', '9223372036854775807'],
  ])('accepts %s and returns %s', (input, expected) => {
    expect(pipe.transform(input)).toBe(expected);
  });

  it.each(['0', '-1', '1.5', 'abc', '', '9223372036854775808'])('rejects %s', (input) => {
    expect(() => pipe.transform(input)).toThrow(BadRequestException);
  });
});
