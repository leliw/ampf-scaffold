import { Component, effect, forwardRef, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

import { DynamicFormGroup, FieldDefinition } from '../form-definition.service';

@Component({
    selector: 'app-dynamic-form-record',
    imports: [
        ReactiveFormsModule,
        MatFormFieldModule,
        MatInputModule,
        MatRadioModule,
        MatCheckboxModule,
        MatDatepickerModule,
        forwardRef(() => DynamicFormRecord),
    ],
    templateUrl: './dynamic-form-record.html',
    styleUrl: './dynamic-form-record.scss',
})
export class DynamicFormRecord {
    fieldDefinitions = input.required<FieldDefinition[] | undefined>();
    formRecord = input.required<DynamicFormGroup>();

    constructor() {
        effect((onCleanup) => {
            const form = this.formRecord();
            this.fieldDefinitions();
            this.syncVisibility();

            const subscription = form.valueChanges.subscribe(() => this.syncVisibility());
            onCleanup(() => subscription.unsubscribe());
        });
    }

    control(key: string): FormControl {
        return this.formRecord().get(key) as FormControl;
    }

    group(key: string): DynamicFormGroup {
        return this.formRecord().get(key) as DynamicFormGroup;
    }

    isVisible(field: FieldDefinition): boolean {
        return this.isFieldVisible(field, this.formRecord());
    }

    private isFieldVisible(
        field: FieldDefinition,
        form: FormGroup,
    ): boolean {
        const condition = field.visible_if;

        return (!condition || form.get(condition.field)?.value === condition.equals);
    }

    private syncVisibility(): void {
        this.syncGroupVisibility(this.fieldDefinitions() ?? [], this.formRecord());
    }

    private syncGroupVisibility(
        fields: FieldDefinition[],
        form: FormGroup,
    ): void {
        for (const field of fields) {
            const control = form.get([field.key]);
            if (!control) {
                continue;
            }
            if (!this.isFieldVisible(field, form)) {
                if (control.enabled) {
                    control.disable({ emitEvent: false });
                }
                continue;
            }
            if (control.disabled) {
                control.enable({ emitEvent: false });
            }
            if (field.type === 'group' && control instanceof FormGroup) {
                this.syncGroupVisibility(field.children ?? [], control);
            }
        }
    }
    isDateRangeStart(index: number): boolean {
        const fields = this.fieldDefinitions() ?? [];
        const current = fields[index];
        const next = fields[index + 1];

        if (!current || !next || current.type !== 'date' || next.type !== 'date') {
            return false;
        }

        if (!current.key.startsWith('start_')) {
            return false;
        }

        const suffix = current.key.substring('start_'.length);
        return next.key === `end_${suffix}`;
    }

    isDateRangeEnd(index: number): boolean {
        const fields = this.fieldDefinitions() ?? [];
        const current = fields[index];
        const previous = fields[index - 1];

        if (!current || !previous || current.type !== 'date' || previous.type !== 'date') {
            return false;
        }

        if (!current.key.startsWith('end_')) {
            return false;
        }

        const suffix = current.key.substring('end_'.length);
        return previous.key === `start_${suffix}`;
    }

    endKey(startKey: string): string {
        return startKey.replace(/^start_/, 'end_');
    }
}
