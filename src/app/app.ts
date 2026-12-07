import { Component, HostListener, signal } from '@angular/core';

type Operator = '+' | '-' | '×' | '÷';
type KeyKind = 'fn' | 'op' | 'num' | 'eq';

interface CalculatorKey {
  label: string;
  value: string;
  kind: KeyKind;
  span?: boolean;
}

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly display = signal('0');
  readonly pendingOperator = signal<Operator | null>(null);
  readonly accumulator = signal<number | null>(null);
  readonly waitingForOperand = signal(false);
  readonly lastOperand = signal<number | null>(null);
  readonly lastOperator = signal<Operator | null>(null);
  readonly errored = signal(false);

  readonly keys: CalculatorKey[] = [
    { label: 'C', value: 'clear', kind: 'fn' },
    { label: '⌫', value: 'backspace', kind: 'fn' },
    { label: '±', value: 'sign', kind: 'fn' },
    { label: '÷', value: '÷', kind: 'op' },
    { label: '7', value: '7', kind: 'num' },
    { label: '8', value: '8', kind: 'num' },
    { label: '9', value: '9', kind: 'num' },
    { label: '×', value: '×', kind: 'op' },
    { label: '4', value: '4', kind: 'num' },
    { label: '5', value: '5', kind: 'num' },
    { label: '6', value: '6', kind: 'num' },
    { label: '−', value: '-', kind: 'op' },
    { label: '1', value: '1', kind: 'num' },
    { label: '2', value: '2', kind: 'num' },
    { label: '3', value: '3', kind: 'num' },
    { label: '+', value: '+', kind: 'op' },
    { label: '0', value: '0', kind: 'num', span: true },
    { label: '.', value: 'decimal', kind: 'num' },
    { label: '=', value: 'equals', kind: 'eq' },
  ];

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const key = event.key;
    let value: string | null = null;

    if (/^[0-9]$/.test(key)) {
      value = key;
    } else if (key === '.') {
      value = 'decimal';
    } else if (key === '+') {
      value = '+';
    } else if (key === '-') {
      value = '-';
    } else if (key === '*') {
      value = '×';
    } else if (key === '/') {
      value = '÷';
    } else if (key === 'Enter' || key === '=') {
      value = 'equals';
    } else if (key === 'Escape' || key.toLowerCase() === 'c') {
      value = 'clear';
    } else if (key === 'Backspace') {
      value = 'backspace';
    } else {
      return;
    }

    event.preventDefault();
    this.press(value);
  }

  press(value: string): void {
    switch (value) {
      case 'clear':
        this.reset();
        break;
      case 'backspace':
        this.backspace();
        break;
      case 'sign':
        this.toggleSign();
        break;
      case 'decimal':
        this.inputDecimal();
        break;
      case 'equals':
        this.equals();
        break;
      case '+':
      case '-':
      case '×':
      case '÷':
        this.setOperator(value as Operator);
        break;
      default:
        this.inputDigit(value);
    }
  }

  private inputDigit(digit: string): void {
    if (this.errored()) this.reset();

    if (this.waitingForOperand()) {
      this.display.set(digit);
      this.waitingForOperand.set(false);
      return;
    }

    const current = this.display();
    if (current === '0') {
      this.display.set(digit);
    } else if (current.replace('-', '').length < 12) {
      this.display.set(current + digit);
    }
  }

  private inputDecimal(): void {
    if (this.errored()) this.reset();

    if (this.waitingForOperand()) {
      this.display.set('0.');
      this.waitingForOperand.set(false);
      return;
    }

    const current = this.display();
    if (!current.includes('.')) {
      this.display.set(current + '.');
    }
  }

  private setOperator(operator: Operator): void {
    if (this.errored()) return;

    const current = Number(this.display());
    const pending = this.pendingOperator();
    const accumulated = this.accumulator();

    if (pending && accumulated !== null && !this.waitingForOperand()) {
      const result = this.calculate(accumulated, current, pending);
      if (result === null) return;
      this.display.set(this.format(result));
      this.accumulator.set(result);
    } else {
      this.accumulator.set(current);
    }

    this.pendingOperator.set(operator);
    this.waitingForOperand.set(true);
    this.lastOperand.set(null);
    this.lastOperator.set(null);
  }

  private equals(): void {
    if (this.errored()) return;

    const current = Number(this.display());
    const operator = this.pendingOperator();
    const accumulated = this.accumulator();
    let result: number | null = null;

    if (operator && accumulated !== null && !this.waitingForOperand()) {
      result = this.calculate(accumulated, current, operator);
      this.lastOperand.set(current);
      this.lastOperator.set(operator);
    } else if (this.lastOperator() && this.lastOperand() !== null) {
      result = this.calculate(current, this.lastOperand()!, this.lastOperator()!);
    }

    if (result === null) return;

    this.display.set(this.format(result));
    this.accumulator.set(null);
    this.pendingOperator.set(null);
    this.waitingForOperand.set(true);
  }

  private calculate(left: number, right: number, operator: Operator): number | null {
    let result: number;

    switch (operator) {
      case '+':
        result = left + right;
        break;
      case '-':
        result = left - right;
        break;
      case '×':
        result = left * right;
        break;
      case '÷':
        if (right === 0) {
          this.fail('Error');
          return null;
        }
        result = left / right;
        break;
    }

    if (!Number.isFinite(result)) {
      this.fail('Error');
      return null;
    }

    return result;
  }

  private toggleSign(): void {
    if (this.errored()) return;

    const current = this.display();
    this.display.set(current.startsWith('-') ? current.slice(1) : `-${current}`);
  }

  private backspace(): void {
    if (this.errored()) {
      this.reset();
      return;
    }
    if (this.waitingForOperand()) return;

    const next = this.display().slice(0, -1);
    this.display.set(next === '' || next === '-' ? '0' : next);
  }

  private fail(message: string): void {
    this.errored.set(true);
    this.display.set(message);
    this.accumulator.set(null);
    this.pendingOperator.set(null);
    this.waitingForOperand.set(true);
    this.lastOperand.set(null);
    this.lastOperator.set(null);
  }

  private reset(): void {
    this.display.set('0');
    this.accumulator.set(null);
    this.pendingOperator.set(null);
    this.waitingForOperand.set(false);
    this.lastOperand.set(null);
    this.lastOperator.set(null);
    this.errored.set(false);
  }

  private format(value: number): string {
    const rounded = Number(value.toPrecision(12));
    if (!Number.isFinite(rounded)) return 'Error';

    const absolute = Math.abs(rounded);
    if (absolute !== 0 && (absolute >= 1e12 || absolute < 1e-9)) {
      return rounded.toExponential(6).replace(/\.?0+e/, 'e');
    }

    return String(rounded);
  }
}
