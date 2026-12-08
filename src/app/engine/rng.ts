/**
 * Injectable random number source. Implementations must return a number in [0, 1).
 * The engine accepts an RNG so tests can be deterministic.
 */
export interface Rng {
  next(): number;
}

export class MathRandomRng implements Rng {
  next(): number {
    return Math.random();
  }
}

/** RNG that returns values from a fixed sequence (for tests). Wraps around if exhausted. */
export class SequenceRng implements Rng {
  private index = 0;

  constructor(private readonly values: readonly number[]) {
    if (values.length === 0) {
      throw new Error('SequenceRng requires at least one value');
    }
  }

  next(): number {
    const value = this.values[this.index % this.values.length];
    this.index += 1;
    return value;
  }
}

export function createSequenceRng(values: readonly number[]): Rng {
  return new SequenceRng(values);
}
