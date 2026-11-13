import { Location } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { finalize } from 'rxjs';
import { DynamicFormRecord } from '../dynamic-form-record/dynamic-form-record';
import { DynamicFormGroup, FieldDefinition, FormDefinitionService } from '../form-definition.service';
import Mustache from 'mustache';

@Component({
    selector: 'app-dynamic-form',
    imports: [
        ReactiveFormsModule,
        MatCardModule,
        MatProgressSpinnerModule,
        MatButtonModule,
        DynamicFormRecord,
        MatSnackBarModule
    ],
    templateUrl: './dynamic-form.html',
    styleUrl: './dynamic-form.scss',
})
export class DynamicForm {
    crudName = input.required<string>();
    recordId = input<string>();

    private definitionService = inject(FormDefinitionService);
    private location = inject(Location);

    crudUrl = computed(() => {
        const name = this.crudName();
        return `/api/${encodeURIComponent(name)}`
    });
    dataUrl = computed(() => {
        const crudUrl = this.crudUrl();
        const id = this.recordId();
        return id ? `${crudUrl}/${encodeURIComponent(id)}` : crudUrl;
    });
    definitionResource = this.definitionService.getResource(this.crudName);
    definition = computed(() => this.definitionResource.value());

    dataResource = httpResource<Record<string, unknown> | undefined>(() => {
        const recordId = this.recordId();
        if (recordId === undefined) {
            return undefined;
        }
        return this.dataUrl();
    });
    data = computed(() => this.dataResource.value());
    title = computed(() => {
        const recordId = this.recordId();
        const recordLabel = this.definition()?.record_label;
        const data = this.data() ?? {};
        let recordTitle = data["title"] ?? data["name"] ?? data["id"] ?? Object.values(data)[0];
        const template = this.definitionResource.value()?.record_title_template;
        if (template) {
            recordTitle = Mustache.render(template, data, undefined, { escape: text => text });
        }
        return recordId === undefined ? `New: ${recordLabel}` : `Edit: ${recordTitle}`;
    });

    formRecord = computed(() => {
        const value = this.data() ?? {};
        const definition = this.definition();
        return definition ? createDynamicFormGroup(definition.fields, value) : new FormGroup({}) as unknown as DynamicFormGroup;
    });

    isCreateMode = computed(() => this.recordId() === undefined);
    isLoading = computed(() => this.definitionResource.isLoading() || this.dataResource.isLoading());
    isSaving = signal(false);
    isBusy = computed(() => this.isLoading() || this.isSaving());

    canSubmit(): boolean {
        const form = this.formRecord();

        return (
            !this.isLoading() &&
            !this.isSaving() &&
            form.dirty &&
            form.valid
        );
    }

    private http = inject(HttpClient);
    private snackBar = inject(MatSnackBar);

    submit(event: Event) {
        event.preventDefault();
        if (!this.canSubmit()) {
            return;
        }
        let value: Record<string, unknown>;

        try {
            value = serializeFormValue(this.definition()?.fields ?? [], this.formRecord().value);
        } catch (error: unknown) {
            this.snackBar.open('Invalid form data.', 'Close', { duration: 3000 });
            console.error('Error serializing form:', error);
            return;
        }

        const recordId = this.recordId();
        const request$ = this.isCreateMode() || recordId === undefined
            ? this.http.post<Record<string, unknown>>(this.dataUrl(), value)
            : this.http.patch<Record<string, unknown>>(this.dataUrl(), value);

        this.isSaving.set(true);
        request$.pipe(
            finalize(() => this.isSaving.set(false))
        ).subscribe({
            next: () => {
                this.snackBar.open('Saved successfully!', 'Close', { duration: 3000 });
                this.location.back();
            },
            error: error => {
                this.snackBar.open('Error saving.', 'Close', { duration: 3000 });
                console.error('Error saving:', error);
            }
        });
    }

    cancel(): void {
        this.location.back();
    }
}


function createDynamicFormGroup(
    fields: FieldDefinition[],
    value: Record<string, unknown> = {},
): DynamicFormGroup {
    const controls: Record<string, AbstractControl> = {};

    for (const field of fields) {
        const fieldValue = value[field.key];
        if (field.type === 'group') {
            const groupValue =
                fieldValue &&
                    typeof fieldValue === 'object' &&
                    !Array.isArray(fieldValue)
                    ? fieldValue as Record<string, unknown>
                    : {};
            controls[field.key] = createDynamicFormGroup(
                field.children ?? [],
                groupValue,
            );
            continue;
        }
        const initialValue =
            field.type === 'radio'
                ? fieldValue ?? field.options?.[0] ?? null
                : field.type === 'checkbox'
                    ? fieldValue ?? false
                    : fieldValue ?? null;

        controls[field.key] = new FormControl(
            initialValue,
            field.required && field.type !== 'checkbox' ? [Validators.required] : [],
        );
    }
    return new FormGroup(controls) as unknown as DynamicFormGroup;
}

function serializeFormValue(
    fields: FieldDefinition[],
    value: Record<string, unknown>,
): Record<string, unknown> {
    const result: Record<string, unknown> = { ...value };

    for (const field of fields) {
        if (!Object.prototype.hasOwnProperty.call(value, field.key)) {
            continue;
        }
        const fieldValue = value[field.key];
        if (!field.required && fieldValue === null) {
            delete result[field.key];
            continue;
        }
        if (field.type === 'group') {
            if (
                fieldValue !== null &&
                typeof fieldValue === 'object' &&
                !Array.isArray(fieldValue) &&
                !(fieldValue instanceof Date)
            ) {
                result[field.key] = serializeFormValue(
                    field.children ?? [],
                    fieldValue as Record<string, unknown>,
                );
            }
            continue;
        }

        if (field.type === 'date' && fieldValue instanceof Date) {
            result[field.key] = formatLocalDate(fieldValue);
        }
    }
    return result;
}

function formatLocalDate(value: Date): string {
    if (Number.isNaN(value.getTime())) {
        throw new Error('Cannot serialize an invalid date.');
    }

    const year = String(value.getFullYear()).padStart(4, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}
