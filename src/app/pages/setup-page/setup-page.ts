import { Component, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GameStore } from '../../store/game.store';

const integerValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  if (value === null || value === '') return null;
  return Number.isInteger(Number(value)) ? null : { integer: true };
};

const notBlankValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  return typeof value === 'string' && value.trim().length > 0 ? null : { blank: true };
};

@Component({
  selector: 'app-setup-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './setup-page.html',
  styleUrl: './setup-page.css',
})
export class SetupPage {
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);

  readonly error = this.store.error;

  readonly form = this.formBuilder.nonNullable.group(
    {
      playerName: [this.store.config().playerName, [Validators.required, notBlankValidator, Validators.maxLength(20)]],
      botCount: [this.store.config().botCount, [Validators.required, Validators.min(1), Validators.max(8), integerValidator]],
      startingStack: [this.store.config().startingStack, [Validators.required, Validators.min(1), integerValidator]],
      smallBlind: [this.store.config().smallBlind, [Validators.required, Validators.min(1), integerValidator]],
      bigBlind: [this.store.config().bigBlind, [Validators.required, Validators.min(1), integerValidator]],
    },
    { validators: tableLimitsValidator },
  );

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    try {
      this.store.initNewGame({
        playerName: value.playerName.trim(),
        botCount: Number(value.botCount),
        startingStack: Number(value.startingStack),
        smallBlind: Number(value.smallBlind),
        bigBlind: Number(value.bigBlind),
      });
      void this.router.navigate(['/table']);
    } catch {
      // The store exposes the failure via its error signal.
    }
  }

  showError(controlName: 'playerName' | 'botCount' | 'startingStack' | 'smallBlind' | 'bigBlind'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  showTableError(): boolean {
    return this.form.hasError('tableLimits') && (this.form.touched || this.form.dirty);
  }
}

function tableLimitsValidator(group: AbstractControl): ValidationErrors | null {
  const startingStack = Number(group.get('startingStack')?.value);
  const smallBlind = Number(group.get('smallBlind')?.value);
  const bigBlind = Number(group.get('bigBlind')?.value);

  if (!Number.isFinite(startingStack) || !Number.isFinite(smallBlind) || !Number.isFinite(bigBlind)) {
    return null;
  }
  if (bigBlind < smallBlind) return { tableLimits: 'Big blind must be at least the small blind.' };
  if (startingStack < bigBlind) return { tableLimits: 'Starting stack must be at least one big blind.' };
  return null;
}
